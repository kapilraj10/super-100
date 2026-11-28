import { Request, Response } from "express";
import { rateLimit } from "express-rate-limit";
import jwt from "jsonwebtoken";
import { createHash } from "crypto";
import { isIP } from "net";

const readPositiveInt = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

const GLOBAL_WINDOW_MS = readPositiveInt("RATE_LIMIT_GLOBAL_WINDOW_MS", 15 * 60 * 1000);
const GLOBAL_MAX = readPositiveInt("RATE_LIMIT_GLOBAL_MAX", 1000);
const STRICT_WINDOW_MS = readPositiveInt("RATE_LIMIT_STRICT_WINDOW_MS", 15 * 60 * 1000);
const STRICT_MAX = readPositiveInt("RATE_LIMIT_STRICT_MAX", 10);

const trustProxyEnabled = (req: Request): boolean => {
  const setting = req.app.get("trust proxy");
  return typeof setting === "number" ? setting > 0 : Boolean(setting);
};

export const clientIp = (req: Request): string => {
  const cfHeader = req.headers["cf-connecting-ip"];
  const cfValue = Array.isArray(cfHeader) ? cfHeader[0] : cfHeader;
  const cfIp = typeof cfValue === "string" ? cfValue.split(",")[0].trim() : "";

  if (trustProxyEnabled(req) && isIP(cfIp)) return cfIp;
  return req.ip || req.socket.remoteAddress || "0.0.0.0";
};

const authenticatedUserId = (req: Request): string | null => {
  const authorization = req.headers.authorization;
  const token =
    authorization && authorization.startsWith("Bearer ")
      ? authorization.slice(7).trim()
      : req.cookies?.access_token;

  if (typeof token !== "string" || !token) return null;

  try {
    const decoded = jwt.verify(token, process.env.ACCESS_TOKEN || "") as {
      id?: unknown;
    };
    return typeof decoded.id === "string" && decoded.id ? decoded.id : null;
  } catch {
    return null;
  }
};

const sensitiveIdentifier = (req: Request): string => {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = body.email;
  if (typeof email === "string" && email.trim()) return `email:${email.trim().toLowerCase()}`;

  const phone = body.phone ?? body.mobile;
  if (typeof phone === "string" && phone.trim()) return `phone:${phone.trim()}`;

  const activationToken = body.activation_token;
  if (typeof activationToken === "string" && activationToken.trim()) {
    const hash = createHash("sha256").update(activationToken).digest("hex").slice(0, 32);
    return `token:${hash}`;
  }

  return "";
};

const rateLimitHandler = (windowMs: number) => (req: Request, res: Response) => {
  const resetTime = (req as Request & { rateLimit?: { resetTime?: Date } }).rateLimit?.resetTime;
  const retryAfter = resetTime
    ? Math.max(1, Math.ceil((resetTime.getTime() - Date.now()) / 1000))
    : Math.ceil(windowMs / 1000);

  res.setHeader("Retry-After", String(retryAfter));
  res.status(429).json({
    message: "Too many requests. Please try again shortly.",
    code: "RATE_LIMITED",
  });
};

export const globalLimiter = rateLimit({
  windowMs: GLOBAL_WINDOW_MS,
  max: GLOBAL_MAX,
  standardHeaders: "draft-6",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const userId = authenticatedUserId(req);
    return userId ? `user:${userId}` : `ip:${clientIp(req)}`;
  },
  handler: rateLimitHandler(GLOBAL_WINDOW_MS),
});

export const strictLimiter = rateLimit({
  windowMs: STRICT_WINDOW_MS,
  max: STRICT_MAX,
  standardHeaders: "draft-6",
  legacyHeaders: false,
  keyGenerator: (req) => {
    const ip = clientIp(req);
    const identifier = sensitiveIdentifier(req);
    return identifier ? `strict:${ip}:${identifier}` : `strict:${ip}`;
  },
  handler: rateLimitHandler(STRICT_WINDOW_MS),
});
