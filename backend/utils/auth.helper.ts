require("dotenv").config();
import jwt, { Secret } from "jsonwebtoken";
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

interface ActivationToken {
  token: string;
  activationCode: string;
}

interface ActivationTokenPayload {
  user: PendingRegistrationUser;
  activationCode: string;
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

export const createActivationToken = (
  user: PendingRegistrationUser
): ActivationToken => {
  const activationCode = Math.floor(1000 + Math.random() * 9000).toString();
  const token = jwt.sign(
    { user, activationCode },
    process.env.ACTIVATION_SECRET as Secret,
    { expiresIn: "5m" }
  );

  return { token, activationCode };
};

export const verifyActivationToken = (
  token: string,
  ignoreExpiration = false
): ActivationTokenPayload =>
  jwt.verify(token, process.env.ACTIVATION_SECRET as string, {
    ignoreExpiration,
  }) as ActivationTokenPayload;

export const sendActivationOtp = async (
  user: PendingRegistrationUser
): Promise<string> => {
  const activationToken = createActivationToken(user);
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
