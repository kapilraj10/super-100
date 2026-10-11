require("dotenv").config();
import { createHash, randomBytes } from "crypto";
import ErrorHandler from "./ErrorHandler";
import { redis } from "./redis";
import sendMail from "./sendMail";

export const RESET_TOKEN_TTL_SECONDS = 15 * 60;
const RESET_COOLDOWN_SECONDS = 60;
const RESET_REQUEST_WINDOW_SECONDS = 60 * 60;
const RESET_MAX_REQUESTS = 5;

const hashToken = (token: string) =>
  createHash("sha256").update(token).digest("hex");

// only the hash is stored, so a leaked redis dump can't be used to reset passwords
const tokenKey = (tokenHash: string) => `pwd_reset:${tokenHash}`;
const userTokenKey = (userId: string) => `pwd_reset_user:${userId}`;
const emailKey = (type: string, email: string) =>
  `${type}:${email.trim().toLowerCase()}`;

// Applied before we know whether the account exists, so the response never
// reveals which emails are registered.
export const checkResetRequestLimits = async (email: string): Promise<void> => {
  if (await redis.get(emailKey("pwd_reset_cooldown", email))) {
    throw new ErrorHandler(
      "Please wait a minute before requesting another reset link.",
      429
    );
  }

  const countKey = emailKey("pwd_reset_count", email);
  const count = await redis.incr(countKey);
  if (count === 1) {
    await redis.expire(countKey, RESET_REQUEST_WINDOW_SECONDS);
  }
  if (count > RESET_MAX_REQUESTS) {
    throw new ErrorHandler(
      "Too many reset requests. Please try again in an hour.",
      429
    );
  }

  await redis.set(
    emailKey("pwd_reset_cooldown", email),
    "true",
    "EX",
    RESET_COOLDOWN_SECONDS
  );
};

const webBaseUrl = () =>
  (
    process.env.CLIENT_URL ||
    process.env.ORIGIN?.split(",")[0] ||
    "https://lms.kapilrajkc.com.np"
  ).replace(/\/+$/, "");

export const sendPasswordResetMail = async (
  user: { _id: any; name: string; email: string },
  fromApp: boolean
): Promise<void> => {
  const userId = user._id.toString();
  const token = randomBytes(32).toString("hex");
  const tokenHash = hashToken(token);

  // a new link invalidates any earlier one
  const previous = await redis.get(userTokenKey(userId));
  await redis
    .multi()
    .del(...(previous ? [tokenKey(previous)] : []), userTokenKey(userId))
    .set(tokenKey(tokenHash), userId, "EX", RESET_TOKEN_TTL_SECONDS)
    .set(userTokenKey(userId), tokenHash, "EX", RESET_TOKEN_TTL_SECONDS)
    .exec();

  await sendMail({
    email: user.email,
    subject: "Reset your Super100 password",
    template: "reset-password-mail.ejs",
    data: {
      user: { name: user.name },
      resetUrl: `${webBaseUrl()}/reset-password?token=${token}`,
      appResetUrl: fromApp ? `super100://reset-password?token=${token}` : null,
      expiresInMinutes: RESET_TOKEN_TTL_SECONDS / 60,
    },
  });
};

// Returns the user id the token belongs to, or null if invalid/expired.
export const getResetTokenUserId = async (
  token: string
): Promise<string | null> => redis.get(tokenKey(hashToken(token)));

export const consumeResetToken = async (
  token: string,
  userId: string
): Promise<void> => {
  await redis.del(tokenKey(hashToken(token)), userTokenKey(userId));
};
