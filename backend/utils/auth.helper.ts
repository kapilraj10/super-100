require("dotenv").config();
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  createHmac,
  randomInt,
  randomBytes,
  timingSafeEqual,
} from "crypto";
import ErrorHandler from "./ErrorHandler";
import { redis } from "./redis";
import sendMail from "./sendMail";

export interface PendingRegistrationUser {
  name: string;
  email: string;
  phone?: string;
  password: string;
  avatar?: string;
}

// Nepali mobile numbers: 10 digits starting with 9 (98…, 97…, 96…), with an
// optional +977 / 977 / 0 prefix and spaces or dashes. Returns the bare
// 10-digit number, or null when it isn't a valid mobile number.
export const normalizePhone = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  let digits = value.replace(/[\s\-()]/g, "");
  if (digits.startsWith("+")) digits = digits.slice(1);
  if (/^977\d{10}$/.test(digits)) digits = digits.slice(3);
  else if (/^0\d{10}$/.test(digits)) digits = digits.slice(1);
  return /^9\d{9}$/.test(digits) ? digits : null;
};

export interface ActivationToken {
  token: string;
  activationCode: string;
}

export interface ActivationTokenPayload {
  user: PendingRegistrationUser;
  activationCodeHash: string;
}

interface StoredActivationRecord {
  name: string;
  email: string;
  phone: string;
  activationCodeHash: string;
  encryptedPassword: string;
  iv: string;
  authTag: string;
  expiresAt: number;
}

const OTP_COOLDOWN_SECONDS = 60;
const OTP_REQUEST_WINDOW_SECONDS = 60 * 60;
const OTP_MAX_RESENDS = 3;
const OTP_MAX_REQUESTS = OTP_MAX_RESENDS + 1;
const OTP_ATTEMPT_WINDOW_SECONDS = 5 * 60;
const OTP_MAX_FAILED_ATTEMPTS = 3;
const OTP_LOCK_SECONDS = 30 * 60;

const otpKey = (type: string, email: string) =>
  `${type}:${email.trim().toLowerCase()}`;

export const checkOtpRestrictions = async (email: string): Promise<void> => {
  const [attemptLock, spamLock, cooldown] = await redis.mget(
    otpKey("otp_lock", email),
    otpKey("otp_spam_lock", email),
    otpKey("otp_cooldown", email)
  );

  if (attemptLock) {
    throw new ErrorHandler(
      "Account locked due to multiple failed OTP attempts. Please try again later.",
      400
    );
  }
  if (spamLock) {
    throw new ErrorHandler(
      "Too many OTP requests. Please wait 1 hour before requesting a new OTP.",
      400
    );
  }
  if (cooldown) {
    throw new ErrorHandler(
      "Please wait before requesting a new OTP.",
      400
    );
  }
};

export const trackOtpRequest = async (email: string): Promise<void> => {
  const requestKey = otpKey("otp_request_count", email);
  const requestCount = await redis.incr(requestKey);

  if (requestCount === 1) {
    await redis.expire(requestKey, OTP_REQUEST_WINDOW_SECONDS);
  }
  if (requestCount > OTP_MAX_REQUESTS) {
    await redis.set(
      otpKey("otp_spam_lock", email),
      "locked",
      "EX",
      OTP_REQUEST_WINDOW_SECONDS
    );
    throw new ErrorHandler(
      "Too many OTP requests. Please wait 1 hour before requesting a new OTP.",
      400
    );
  }
};

export const checkOtpAttemptLock = async (email: string): Promise<void> => {
  if (await redis.get(otpKey("otp_lock", email))) {
    throw new ErrorHandler(
      "Account locked for 30 minutes due to multiple failed OTP attempts. Please try again later.",
      400
    );
  }
};

export const recordFailedOtpAttempt = async (email: string): Promise<never> => {
  const attemptKey = otpKey("otp_attempts", email);
  const failedAttempts = await redis.incr(attemptKey);

  if (failedAttempts === 1) {
    await redis.expire(attemptKey, OTP_ATTEMPT_WINDOW_SECONDS);
  }
  if (failedAttempts >= OTP_MAX_FAILED_ATTEMPTS) {
    await redis
      .multi()
      .set(otpKey("otp_lock", email), "locked", "EX", OTP_LOCK_SECONDS)
      .del(attemptKey)
      .exec();
    throw new ErrorHandler(
      "Account locked for 30 minutes due to multiple failed OTP attempts. Please try again later.",
      400
    );
  }

  throw new ErrorHandler(
    `Invalid activation code. ${OTP_MAX_FAILED_ATTEMPTS - failedAttempts} attempts remaining.`,
    400
  );
};

export const clearOtpAttempts = async (email: string): Promise<void> => {
  await redis.del(otpKey("otp_attempts", email));
};

const ACTIVATION_TTL_SECONDS = 5 * 60;
const activationEncryptionKey = (): Buffer => {
  const secret = process.env.ACTIVATION_SECRET;
  if (
    !secret ||
    secret.length < 32 ||
    secret.startsWith("replace_with_") ||
    secret.startsWith("your_")
  ) {
    throw new ErrorHandler(
      "ACTIVATION_SECRET must be set to a unique secret of at least 32 characters",
      500
    );
  }
  return createHash("sha256")
    .update(`${secret}:activation-encryption`)
    .digest();
};

const sha256 = (value: string): Buffer => createHash("sha256").update(value).digest();
const activationCodeDigest = (code: string): Buffer =>
  createHmac("sha256", activationEncryptionKey()).update(code).digest();
const activationKey = (tokenHash: string) => `activation:${tokenHash}`;

export const matchesActivationCode = (
  payload: ActivationTokenPayload,
  code: string
): boolean => {
  const expected = Buffer.from(payload.activationCodeHash, "hex");
  const actual = activationCodeDigest(String(code));
  return expected.length === actual.length && timingSafeEqual(expected, actual);
};

const readActivationRecord = async (
  token: string,
  ignoreExpiration: boolean
): Promise<StoredActivationRecord> => {
  const raw = await redis.get(activationKey(sha256(token).toString("hex")));
  if (!raw) throw new ErrorHandler("Invalid or expired activation token", 400);
  const record = JSON.parse(raw) as StoredActivationRecord;
  if (!ignoreExpiration && Date.now() > record.expiresAt) {
    throw new ErrorHandler("Activation token expired", 400);
  }
  return record;
};

const decryptPassword = (record: StoredActivationRecord): string => {
  const decipher = createDecipheriv(
    "aes-256-gcm",
    activationEncryptionKey(),
    Buffer.from(record.iv, "base64")
  );
  decipher.setAuthTag(Buffer.from(record.authTag, "base64"));
  return Buffer.concat([
    decipher.update(Buffer.from(record.encryptedPassword, "base64")),
    decipher.final(),
  ]).toString("utf8");
};

export const createActivationToken = async (
  user: PendingRegistrationUser
): Promise<ActivationToken> => {
  const activationCode = randomInt(1000, 10000).toString();
  const token = randomBytes(32).toString("base64url");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", activationEncryptionKey(), iv);
  const encryptedPassword = Buffer.concat([
    cipher.update(user.password, "utf8"),
    cipher.final(),
  ]).toString("base64");

  const record: StoredActivationRecord = {
    name: user.name,
    email: user.email,
    phone: user.phone || "",
    activationCodeHash: activationCodeDigest(activationCode).toString("hex"),
    encryptedPassword,
    iv: iv.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
    expiresAt: Date.now() + ACTIVATION_TTL_SECONDS * 1000,
  };

  await redis.set(
    activationKey(sha256(token).toString("hex")),
    JSON.stringify(record),
    "EX",
    ACTIVATION_TTL_SECONDS
  );

  return { token, activationCode };
};

export const verifyActivationToken = async (
  token: string,
  ignoreExpiration = false
): Promise<ActivationTokenPayload> => {
  const record = await readActivationRecord(token, ignoreExpiration);
  return {
    user: {
      name: record.name,
      email: record.email,
      phone: record.phone,
      password: decryptPassword(record),
    },
    activationCodeHash: record.activationCodeHash,
  };
};

export const consumeActivationToken = async (
  token: string
): Promise<PendingRegistrationUser> => {
  const key = activationKey(sha256(token).toString("hex"));
  const raw = await redis.getdel(key);
  if (!raw) throw new ErrorHandler("Invalid or already used activation token", 400);
  const record = JSON.parse(raw) as StoredActivationRecord;
  if (Date.now() > record.expiresAt) {
    throw new ErrorHandler("Activation token expired", 400);
  }
  return {
    name: record.name,
    email: record.email,
    phone: record.phone,
    password: decryptPassword(record),
  };
};

export const sendActivationOtp = async (
  user: PendingRegistrationUser
): Promise<string> => {
  const activationToken = await createActivationToken(user);
  const data = {
    user: { name: user.name },
    activationCode: activationToken.activationCode,
  };

  await sendMail({
    email: user.email,
    subject: "Activate your account",
    template: "activation-mail.ejs",
    data,
  });
  await redis.set(
    otpKey("otp_cooldown", user.email),
    "true",
    "EX",
    OTP_COOLDOWN_SECONDS
  );

  return activationToken.token;
};

export const sendRestrictedActivationOtp = async (
  user: PendingRegistrationUser
): Promise<string> => {
  await checkOtpRestrictions(user.email);
  await trackOtpRequest(user.email);
  return sendActivationOtp(user);
};
