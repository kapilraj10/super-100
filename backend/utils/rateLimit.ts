import { createHmac } from "crypto";
import { Request, RequestHandler, Response } from "express";
import { rateLimit } from "express-rate-limit";
import RedisStore, { RedisReply } from "rate-limit-redis";
import { verifyRequestAccessToken } from "./token";
import { redis } from "./redis";
import ErrorHandler from "./ErrorHandler";
import { getVerifiedClientIp } from "./proxySecurity";
import { timeMiddleware } from "./performanceDiagnostics";
import { createRateLimitDiagnostics } from "./rateLimitDiagnostics";

const readPositiveInt = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
};

const identifierHashSecret =
  process.env.RATE_LIMIT_HASH_SECRET || process.env.ACCESS_TOKEN;
if (!identifierHashSecret) {
  throw new Error("ACCESS_TOKEN must be configured for rate-limit identifier hashing");
}

const LEGACY_STRICT_WINDOW_MS = readPositiveInt(
  "RATE_LIMIT_STRICT_WINDOW_MS",
  15 * 60 * 1000
);
const LEGACY_STRICT_MAX = readPositiveInt("RATE_LIMIT_STRICT_MAX", 10);

const LIMITS = {
  global: {
    windowMs: readPositiveInt("RATE_LIMIT_GLOBAL_WINDOW_MS", 15 * 60 * 1000),
    max: readPositiveInt("RATE_LIMIT_GLOBAL_MAX", 1000),
  },
  login: {
    windowMs: readPositiveInt(
      "RATE_LIMIT_LOGIN_WINDOW_MS",
      LEGACY_STRICT_WINDOW_MS
    ),
    max: readPositiveInt("RATE_LIMIT_LOGIN_MAX", LEGACY_STRICT_MAX),
  },
  registration: {
    windowMs: readPositiveInt(
      "RATE_LIMIT_REGISTRATION_WINDOW_MS",
      60 * 60 * 1000
    ),
    max: readPositiveInt(
      "RATE_LIMIT_REGISTRATION_MAX",
      Math.min(5, LEGACY_STRICT_MAX)
    ),
  },
  otp: {
    windowMs: readPositiveInt("RATE_LIMIT_OTP_WINDOW_MS", LEGACY_STRICT_WINDOW_MS),
    max: readPositiveInt(
      "RATE_LIMIT_OTP_MAX",
      Math.min(5, LEGACY_STRICT_MAX)
    ),
  },
  passwordReset: {
    windowMs: readPositiveInt(
      "RATE_LIMIT_PASSWORD_RESET_WINDOW_MS",
      60 * 60 * 1000
    ),
    max: readPositiveInt(
      "RATE_LIMIT_PASSWORD_RESET_MAX",
      Math.min(5, LEGACY_STRICT_MAX)
    ),
  },
  refresh: {
    windowMs: readPositiveInt(
      "RATE_LIMIT_REFRESH_WINDOW_MS",
      LEGACY_STRICT_WINDOW_MS
    ),
    max: readPositiveInt("RATE_LIMIT_REFRESH_MAX", 30),
  },
  video: {
    windowMs: readPositiveInt("RATE_LIMIT_VIDEO_WINDOW_MS", 60 * 1000),
    max: readPositiveInt("RATE_LIMIT_VIDEO_MAX", 10),
  },
  paymentInitiation: {
    windowMs: readPositiveInt(
      "RATE_LIMIT_PAYMENT_WINDOW_MS",
      LEGACY_STRICT_WINDOW_MS
    ),
    max: readPositiveInt("RATE_LIMIT_PAYMENT_INIT_MAX", 10),
  },
  paymentVerification: {
    windowMs: readPositiveInt(
      "RATE_LIMIT_PAYMENT_WINDOW_MS",
      LEGACY_STRICT_WINDOW_MS
    ),
    max: readPositiveInt("RATE_LIMIT_PAYMENT_VERIFY_MAX", 20),
  },
  upload: {
    windowMs: readPositiveInt(
      "RATE_LIMIT_UPLOAD_WINDOW_MS",
      LEGACY_STRICT_WINDOW_MS
    ),
    max: readPositiveInt("RATE_LIMIT_UPLOAD_MAX", 10),
  },
  quizSubmission: {
    windowMs: readPositiveInt(
      "RATE_LIMIT_QUIZ_WINDOW_MS",
      LEGACY_STRICT_WINDOW_MS
    ),
    max: readPositiveInt("RATE_LIMIT_QUIZ_SUBMISSION_MAX", 30),
  },
  chatWrite: {
    windowMs: readPositiveInt("RATE_LIMIT_CHAT_WINDOW_MS", 60 * 1000),
    max: readPositiveInt("RATE_LIMIT_CHAT_WRITE_MAX", 60),
  },
  adminSensitive: {
    windowMs: readPositiveInt("RATE_LIMIT_ADMIN_WINDOW_MS", 60 * 1000),
    max: readPositiveInt("RATE_LIMIT_ADMIN_MAX", 30),
  },
  pageView: {
    windowMs: readPositiveInt("RATE_LIMIT_PAGEVIEW_WINDOW_MS", 60 * 1000),
    max: readPositiveInt("RATE_LIMIT_PAGEVIEW_MAX", 120),
  },
};

const clientIp = (req: Request): string => {
  return getVerifiedClientIp(req);
};

const authenticatedUserId = (req: Request): string | null => {
  const authorization = req.headers.authorization;
  const token =
    authorization && authorization.startsWith("Bearer ")
      ? authorization.slice(7).trim()
      : req.cookies?.access_token;

  if (typeof token !== "string" || !token) return null;

  try {
    const decoded = verifyRequestAccessToken(req, token);
    return typeof decoded.id === "string" && decoded.id ? decoded.id : null;
  } catch {
    return null;
  }
};

export const rateLimitDiagnostics = createRateLimitDiagnostics(
  identifierHashSecret,
  authenticatedUserId
);

const hashIdentifier = (kind: string, value: string): string =>
  `${kind}:${createHmac("sha256", identifierHashSecret)
    .update(value.trim().toLowerCase())
    .digest("hex")}`;

const sensitiveIdentifier = (req: Request): string | null => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = body.email;
  if (typeof email === "string" && email.trim()) {
    return hashIdentifier("email", email);
  }

  const phone = body.phone ?? body.mobile;
  if (typeof phone === "string" && phone.trim()) {
    return hashIdentifier("phone", phone);
  }

  const activation = body.activation_token ?? body.activationToken ?? body.otp;
  if (typeof activation === "string" && activation.trim()) {
    return hashIdentifier("token", activation);
  }

  const refreshToken =
    req.cookies?.refresh_token ?? body.refresh_token ?? body.refreshToken;
  if (typeof refreshToken === "string" && refreshToken.trim()) {
    return hashIdentifier("refresh", refreshToken);
  }

  return null;
};

const userOrIdentifierKey = (req: Request): string => {
  const userId =
    (req.user?._id && String(req.user._id)) ||
    (req.user?.id && String(req.user.id)) ||
    authenticatedUserId(req);
  if (userId) return `user:${userId}`;
  return sensitiveIdentifier(req) ?? `ip:${clientIp(req)}`;
};

const rateLimitHandler = (windowMs: number) => (req: Request, res: Response) => {
  const resetTime = (
    req as Request & { rateLimit?: { resetTime?: Date } }
  ).rateLimit?.resetTime;
  const retryAfter = resetTime
    ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
    : Math.ceil(windowMs / 1000);

  if (res.locals.rateLimitDiagnostic) {
    res.locals.rateLimitDiagnostic.reason = "quota_exhausted";
  }
  res.setHeader("Retry-After", String(retryAfter));
  res.status(429).json({
    success: false,
    message: "Too many requests. Please try again shortly.",
    code: "RATE_LIMITED",
  });
};

const createRedisStore = (name: string): RedisStore => {
  const store = new RedisStore({
    prefix: `super100:rate-limit:v1:${name}:`,
    sendCommand: (...args: string[]) =>
      redis.call(args[0], ...args.slice(1)) as Promise<RedisReply | RedisReply[]>,
  });
  void store.loadedScriptSha1.catch((error: unknown) => {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`Rate-limit Redis initialization failed (${errorName})`);
  });
  return store;
};

type LimiterDefinition = {
  name: string;
  max: number;
  windowMs: number;
  keyGenerator?: (req: Request) => string;
};

export const createRateLimiter = ({
  name,
  max,
  windowMs,
  keyGenerator = userOrIdentifierKey,
}: LimiterDefinition): RequestHandler => {
  const limiter = rateLimit({
    windowMs,
    max,
    standardHeaders: "draft-6",
    legacyHeaders: false,
    keyGenerator: (req, res) => {
      const key = keyGenerator(req);
      const diagnostic = res.locals.rateLimitDiagnostic;
      if (diagnostic) {
        diagnostic.limiter = name;
        diagnostic.scope = key.startsWith("ip:")
          ? "ip"
          : /^(?:quiz-)?user:/.test(key)
            ? "user"
            : "identifier";
      }
      return key;
    },
    handler: rateLimitHandler(windowMs),
    store: createRedisStore(name),
  });

  const rateLimiter: RequestHandler = (req, res, next) => {
    limiter(req, res, (error?: unknown) => {
      if (!error) return next();
      if (res.locals.rateLimitDiagnostic) {
        res.locals.rateLimitDiagnostic.reason = "store_unavailable";
      }
      const errorName = error instanceof Error ? error.name : "UnknownError";
      console.error(`Shared rate limiter unavailable (${name}, ${errorName})`);
      return next(
        new ErrorHandler("Request protection is temporarily unavailable", 503)
      );
    });
  };

  return timeMiddleware(`rate-limit:${name}`, rateLimiter);
};

const userScopedQuizPath = /^\/(?:start-attempt|attempts\/[a-f0-9]{24}(?:\/submit)?|get-quiz\/[a-f0-9]{24}|my-attempts)\/?$/i;
export const globalLimiter = createRateLimiter({
  name: "global",
  ...LIMITS.global,
  keyGenerator: (req) => {
    const userId = userScopedQuizPath.test(req.path) ? authenticatedUserId(req) : null;
    return userId ? `quiz-user:${userId}` : `ip:${clientIp(req)}`;
  },
});
export const loginLimiter = createRateLimiter({
  name: "login",
  ...LIMITS.login,
});
export const registrationLimiter = createRateLimiter({
  name: "registration",
  ...LIMITS.registration,
});
export const otpLimiter = createRateLimiter({
  name: "otp",
  ...LIMITS.otp,
});
export const passwordResetLimiter = createRateLimiter({
  name: "password-reset",
  ...LIMITS.passwordReset,
});
export const refreshLimiter = createRateLimiter({
  name: "refresh",
  ...LIMITS.refresh,
});
export const videoLimiter = createRateLimiter({
  name: "video",
  ...LIMITS.video,
});
export const paymentInitiationLimiter = createRateLimiter({
  name: "payment-initiation",
  ...LIMITS.paymentInitiation,
});
export const paymentVerificationLimiter = createRateLimiter({
  name: "payment-verification",
  ...LIMITS.paymentVerification,
});
export const uploadLimiter = createRateLimiter({
  name: "upload",
  ...LIMITS.upload,
});
export const quizSubmissionLimiter = createRateLimiter({
  name: "quiz-submission",
  ...LIMITS.quizSubmission,
});
export const chatWriteLimiter = createRateLimiter({
  name: "chat-write",
  ...LIMITS.chatWrite,
});
export const adminSensitiveLimiter = createRateLimiter({
  name: "admin-sensitive",
  ...LIMITS.adminSensitive,
});
export const pageViewLimiter = createRateLimiter({
  name: "pageview",
  ...LIMITS.pageView,
  keyGenerator: (req) => `ip:${clientIp(req)}`,
});
