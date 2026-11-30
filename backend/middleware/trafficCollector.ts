import { createHmac } from "crypto";
import { RequestHandler } from "express";
import ipaddr from "ipaddr.js";
import IPReputation from "../models/ipReputation.model";
import SecurityEvent, {
  SecurityEventType,
  SecuritySeverity,
} from "../models/securityEvent.model";
import TrafficLog from "../models/trafficLog.model";
import { redis } from "../utils/redis";
import {
  getVerifiedClientIp,
  isCloudflareAddress,
} from "../utils/proxySecurity";

const hashSecret = process.env.RATE_LIMIT_HASH_SECRET || process.env.ACCESS_TOKEN;
if (!hashSecret) {
  throw new Error("ACCESS_TOKEN must be configured for traffic identifier hashing");
}

const positiveInt = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
  return value;
};

export const riskWindowSeconds = positiveInt("TRAFFIC_RISK_WINDOW_SECONDS", 900);
if (riskWindowSeconds > 86_400) {
  throw new Error("TRAFFIC_RISK_WINDOW_SECONDS must not exceed 86400");
}
const requestThreshold = positiveInt(
  "TRAFFIC_SUSPICIOUS_REQUEST_THRESHOLD",
  300
);
const failedLoginThreshold = positiveInt(
  "TRAFFIC_FAILED_LOGIN_THRESHOLD",
  10
);
const securityResponseThreshold = positiveInt(
  "TRAFFIC_SECURITY_RESPONSE_THRESHOLD",
  30
);

const hashIdentifier = (value: string): string =>
  createHmac("sha256", hashSecret).update(value).digest("hex");

export const normalizeTrafficEndpoint = (url: string): string =>
  url
    .split("?")[0]
    .split("/")
    .map((segment) => {
      if (
        /^[a-f\d]{24}$/i.test(segment) ||
        /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(segment) ||
        /^\d{6,}$/.test(segment) ||
        segment.length > 40
      ) {
        return ":id";
      }
      return segment.slice(0, 40);
    })
    .join("/")
    .slice(0, 180);

const cloudflareCountry = (value: string | undefined): string => {
  const country = value?.trim().toUpperCase();
  return country && /^[A-Z]{2}$/.test(country) && country !== "XX"
    ? country
    : "Unknown";
};

const incrementWindowCounter = async (
  ipHash: string,
  key: string
): Promise<number> => {
  const redisKey = `super100:traffic-risk:v1:${ipHash}:${key}`;
  const result = await redis.eval(
    "local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]); end; return n",
    1,
    redisKey,
    String(riskWindowSeconds)
  );
  return Number(result);
};

type SecurityEventInput = {
  eventType: SecurityEventType;
  severity: SecuritySeverity;
  ip: string;
  userId?: string;
  endpoint: string;
  method: string;
  statusCode: number;
  description: string;
};

const createSecurityEventOnce = async (
  event: SecurityEventInput
): Promise<void> => {
  const eventHash = hashIdentifier(`${event.eventType}:${event.endpoint}`);
  const dedupeKey = `super100:security-event-dedupe:v1:${hashIdentifier(
    event.ip
  )}:${eventHash}`;
  const accepted = await redis.set(dedupeKey, "1", "EX", riskWindowSeconds, "NX");
  if (accepted !== "OK") return;
  try {
    await SecurityEvent.create({ ...event, source: "application" });
  } catch (error) {
    await redis.del(dedupeKey);
    throw error;
  }
};

const riskLevelFor = (score: number): SecuritySeverity => {
  if (score >= 75) return "CRITICAL";
  if (score >= 50) return "HIGH";
  if (score >= 25) return "MEDIUM";
  return "LOW";
};

const recordSuspiciousSignal = async ({
  ip,
  userId,
  endpoint,
  method,
  statusCode,
  eventType,
  severity,
  reasonCode,
  score,
  count,
  description,
}: {
  ip: string;
  userId?: string;
  endpoint: string;
  method: string;
  statusCode: number;
  eventType: SecurityEventType;
  severity: SecuritySeverity;
  reasonCode: string;
  score: number;
  count: number;
  description: string;
}): Promise<void> => {
  const now = new Date();
  const dedupeKey = `super100:security-event-dedupe:v1:${hashIdentifier(ip)}:${reasonCode}`;
  const accepted = await redis.set(dedupeKey, "1", "EX", riskWindowSeconds, "NX");
  if (accepted !== "OK") return;

  const riskScore = Math.min(100, score);
  try {
    const [, reputation] = await Promise.all([
      SecurityEvent.create({
        eventType,
        severity,
        ip,
        userId,
        endpoint,
        method,
        statusCode,
        description,
        source: "application",
        createdAt: now,
      }),
      IPReputation.findOneAndUpdate(
        { ip },
        {
          $setOnInsert: { ip, firstSeen: now },
          $set: { lastSeen: now },
          $max: { riskScore },
          $push: {
            reasons: {
              $each: [{ code: reasonCode, count, lastSeen: now }],
              $slice: -50,
            },
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ),
    ]);
    await IPReputation.updateOne(
      { ip },
      { $set: { riskLevel: riskLevelFor(reputation?.riskScore ?? riskScore) } }
    );
  } catch (error) {
    await redis.del(dedupeKey);
    throw error;
  }
};

const detectSignals = async ({
  ip,
  userId,
  endpoint,
  method,
  statusCode,
  hasBearerToken,
}: {
  ip: string;
  userId?: string;
  endpoint: string;
  method: string;
  statusCode: number;
  hasBearerToken: boolean;
}): Promise<void> => {
  const ipHash = hashIdentifier(ip);
  const normalizedEndpoint = endpoint.toLowerCase();
  const isLogin = /\/login(?:\/|$)/.test(normalizedEndpoint);
  const isOtpEndpoint =
    /activation|otp|forgot-password|reset-password/.test(normalizedEndpoint);
  const loginFailures = isLogin && (statusCode === 400 || statusCode === 401)
    ? await incrementWindowCounter(ipHash, "login-failures")
    : 0;
  const otpFailures =
    isOtpEndpoint && statusCode >= 400
      ? await incrementWindowCounter(ipHash, "otp-failures")
      : 0;
  const securityResponses =
    statusCode === 401 || statusCode === 403 || statusCode === 429
      ? await incrementWindowCounter(ipHash, "security-responses")
      : 0;
  const requestCount = await incrementWindowCounter(ipHash, "requests");

  if (isLogin && statusCode >= 200 && statusCode < 300) {
    await createSecurityEventOnce({
      eventType: "LOGIN_SUCCESS",
      severity: "LOW",
      ip,
      userId,
      endpoint,
      method,
      statusCode,
      description: "Login succeeded",
    });
  }
  if (/\/logout(?:\/|$)/.test(normalizedEndpoint) && statusCode < 400) {
    await createSecurityEventOnce({
      eventType: "LOGOUT",
      severity: "LOW",
      ip,
      userId,
      endpoint,
      method,
      statusCode,
      description: "User logged out",
    });
  }
  if (hasBearerToken && statusCode === 401) {
    await createSecurityEventOnce({
      eventType: "JWT_VALIDATION_FAILURE",
      severity: "MEDIUM",
      ip,
      userId,
      endpoint,
      method,
      statusCode,
      description: "Bearer-authenticated request was rejected",
    });
  }
  if (statusCode === 429) {
    await createSecurityEventOnce({
      eventType: "RATE_LIMIT_EXCEEDED",
      severity: "MEDIUM",
      ip,
      userId,
      endpoint,
      method,
      statusCode,
      description: "Application rate limit was exceeded",
    });
  }
  if (statusCode === 403 && /course|subject/.test(normalizedEndpoint)) {
    await createSecurityEventOnce({
      eventType: "UNAUTHORIZED_COURSE_ACCESS",
      severity: "MEDIUM",
      ip,
      userId,
      endpoint,
      method,
      statusCode,
      description: "Course or subject access was denied",
    });
  }
  if (statusCode >= 400 && /vdocipher|video.*otp/.test(normalizedEndpoint)) {
    await createSecurityEventOnce({
      eventType: "VDOCIPHER_ACCESS_DENIED",
      severity: "MEDIUM",
      ip,
      userId,
      endpoint,
      method,
      statusCode,
      description: "Video playback authorization was denied",
    });
  }
  if (
    statusCode >= 400 &&
    /payment.*(?:verify|confirm)|(?:verify|confirm).*payment/.test(
      normalizedEndpoint
    )
  ) {
    await createSecurityEventOnce({
      eventType: "PAYMENT_VERIFICATION_FAILURE",
      severity: "HIGH",
      ip,
      userId,
      endpoint,
      method,
      statusCode,
      description: "Payment verification request failed",
    });
  }

  if (loginFailures >= failedLoginThreshold) {
    await recordSuspiciousSignal({
      ip,
      userId,
      endpoint,
      method,
      statusCode,
      eventType: "LOGIN_FAILURE",
      severity: "HIGH",
      reasonCode: "REPEATED_LOGIN_FAILURES",
      score: 55,
      count: loginFailures,
      description: "Repeated failed login attempts were detected",
    });
  }
  if (otpFailures >= failedLoginThreshold) {
    await recordSuspiciousSignal({
      ip,
      userId,
      endpoint,
      method,
      statusCode,
      eventType: "OTP_ABUSE",
      severity: "HIGH",
      reasonCode: "REPEATED_OTP_FAILURES",
      score: 55,
      count: otpFailures,
      description: "Repeated activation or password-reset failures were detected",
    });
  }
  if (securityResponses >= securityResponseThreshold) {
    await recordSuspiciousSignal({
      ip,
      userId,
      endpoint,
      method,
      statusCode,
      eventType: statusCode === 429 ? "RATE_LIMIT_EXCEEDED" : "SUSPICIOUS_API_ACTIVITY",
      severity: "HIGH",
      reasonCode: "REPEATED_SECURITY_RESPONSES",
      score: 55,
      count: securityResponses,
      description: "Repeated 401, 403, or 429 responses were detected",
    });
  }
  if (requestCount >= requestThreshold) {
    await recordSuspiciousSignal({
      ip,
      userId,
      endpoint,
      method,
      statusCode,
      eventType: "SUSPICIOUS_API_ACTIVITY",
      severity: "LOW",
      reasonCode: "HIGH_REQUEST_VOLUME",
      score: 20,
      count: requestCount,
      description: "High request volume; review alongside other signals",
    });
  }
};

const logRequest = async (
  req: Parameters<RequestHandler>[0],
  res: Parameters<RequestHandler>[1],
  endpoint: string,
  durationMs: number,
  hasBearerToken: boolean
): Promise<void> => {
  const ip = getVerifiedClientIp(req);
  const trustedCloudflarePeer = isCloudflareAddress(req.socket.remoteAddress);
  const parsedIp = ipaddr.isValid(ip) ? ipaddr.process(ip) : null;
  const userId = req.user?._id ? String(req.user._id) : undefined;
  const blockId = res.locals.ipBlockId as string | undefined;
  const cfRay = trustedCloudflarePeer ? req.get("cf-ray") : undefined;

  await TrafficLog.create({
    ip,
    ipVersion:
      parsedIp instanceof ipaddr.IPv4
        ? "IPv4"
        : parsedIp instanceof ipaddr.IPv6
          ? "IPv6"
          : "Unknown",
    country: trustedCloudflarePeer
      ? cloudflareCountry(req.get("cf-ipcountry"))
      : "Unknown",
    province: "Unknown",
    district: "Unknown",
    city: "Unknown",
    asn: "Unknown",
    cfRayId:
      trustedCloudflarePeer && /^[a-z\d-]{1,64}$/i.test(req.get("cf-ray") || "")
        ? req.get("cf-ray")
        : undefined,
    userId,
    endpoint,
    method: req.method,
    statusCode: res.statusCode,
    durationMs,
    blockId,
    blockSource: blockId ? "application" : undefined,
  });

  await Promise.all([
    IPReputation.findOneAndUpdate(
      { ip },
      {
        $setOnInsert: { ip, firstSeen: new Date() },
        $set: { lastSeen: new Date() },
        $inc: {
          totalRequests: 1,
          failedRequests: res.statusCode >= 400 ? 1 : 0,
        },
      },
      { upsert: true, setDefaultsOnInsert: true }
    ),
    detectSignals({
      ip,
      userId,
      endpoint,
      method: req.method,
      statusCode: res.statusCode,
      hasBearerToken,
    }),
  ]);
};

export const trafficCollector: RequestHandler = (req, res, next) => {
  if (
    req.method === "OPTIONS" ||
    !(req.originalUrl === "/api/v1" || req.originalUrl.startsWith("/api/v1/"))
  ) {
    next();
    return;
  }

  const endpoint = normalizeTrafficEndpoint(req.originalUrl);
  const start = process.hrtime.bigint();
  const hasBearerToken = req.headers.authorization?.startsWith("Bearer ") ?? false;

  res.once("finish", () => {
    const durationMs = Number((process.hrtime.bigint() - start) / 1_000_000n);
    setImmediate(() => {
      void logRequest(req, res, endpoint, durationMs, hasBearerToken).catch(
        (error: unknown) => {
          const errorName = error instanceof Error ? error.name : "UnknownError";
          console.error(`Traffic collection failed (${errorName})`);
        }
      );
    });
  });

  next();
};
