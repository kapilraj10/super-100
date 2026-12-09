import { createHmac } from "crypto";
import { RequestHandler } from "express";
import ipaddr from "ipaddr.js";
import IPReputation from "../models/ipReputation.model";
import SecurityEvent, {
  SecurityEventType,
  SecuritySeverity,
} from "../models/securityEvent.model";
import TrafficLog, {
  TrafficDeviceType,
  TrafficEventType,
  TrafficSourceCategory,
} from "../models/trafficLog.model";
import { redis } from "../utils/redis";
import {
  getVerifiedClientIp,
  isCloudflareAddress,
} from "../utils/proxySecurity";
import { getAllowedOrigins } from "../utils/originSecurity";
import {
  classifyTrafficSource,
  lookupGeo,
  parseDeviceType,
  shouldEnableGeoLookup,
} from "../utils/geoIp";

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

const readRate = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0 || value > 1) {
    console.warn(`${name} must be between 0 and 1; using ${fallback}`);
    return fallback;
  }
  return value;
};

// Successful read traffic is sampled to cut Mongo/Redis writes. Writes,
// authentication flow, 4xx/5xx and blocked-IP requests are always recorded.
const getSampleRate = readRate(
  "TRAFFIC_GET_SAMPLE_RATE",
  process.env.NODE_ENV === "production" ? 0.25 : 1
);
const analyticsConcurrency = positiveInt("TRAFFIC_ANALYTICS_CONCURRENCY", 4);
const analyticsQueueMax = positiveInt("TRAFFIC_ANALYTICS_QUEUE_MAX", 1_000);

const analyticsQueue: Array<() => Promise<void>> = [];
let activeAnalytics = 0;
let droppedAnalytics = 0;
let lastDropLogAt = 0;

const drainAnalyticsQueue = (): void => {
  while (activeAnalytics < analyticsConcurrency && analyticsQueue.length > 0) {
    const task = analyticsQueue.shift();
    if (!task) return;
    activeAnalytics += 1;
    void Promise.resolve()
      .then(task)
      .catch(() => undefined)
      .finally(() => {
        activeAnalytics -= 1;
        drainAnalyticsQueue();
      });
  }
};

const enqueueAnalytics = (task: () => Promise<void>): void => {
  if (analyticsQueue.length >= analyticsQueueMax) {
    droppedAnalytics += 1;
    const now = Date.now();
    if (now - lastDropLogAt >= 10_000) {
      lastDropLogAt = now;
      console.error(
        `Traffic analytics queue full; dropped ${droppedAnalytics} event(s)`
      );
      droppedAnalytics = 0;
    }
    return;
  }
  analyticsQueue.push(task);
  drainAnalyticsQueue();
};

const shouldRecordRequest = (
  req: Parameters<RequestHandler>[0],
  res: Parameters<RequestHandler>[1]
): boolean => {
  const method = req.method.toUpperCase();
  const isRead = method === "GET" || method === "HEAD";
  const isError = res.statusCode >= 400;
  const isBlocked = Boolean(res.locals.ipBlockId);
  if (!isRead || isError || isBlocked) return true;
  if (getSampleRate >= 1) return true;
  if (getSampleRate <= 0) return false;
  return Math.random() < getSampleRate;
};

const hashIdentifier = (value: string): string =>
  createHmac("sha256", hashSecret).update(value).digest("hex");

const visitorIdFor = (ip: string, userAgent: string | undefined, userId?: string): string =>
  hashIdentifier(`visitor:${ip}\u0000${userAgent || ""}\u0000${userId || ""}`).slice(0, 48);

const internalHosts = (): Set<string> => {
  const hosts = new Set<string>();
  for (const origin of getAllowedOrigins()) {
    try {
      hosts.add(new URL(origin).hostname.toLowerCase());
    } catch {
      // ignore malformed configured origins; they are filtered by originSecurity
    }
  }
  for (const value of (process.env.TRAFFIC_INTERNAL_DOMAINS || "").split(",")) {
    const host = value.trim().toLowerCase();
    if (host) hosts.add(host.replace(/^www\./, ""));
  }
  return hosts;
};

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

type TrafficSnapshot = {
  ip: string;
  storeIp?: string;
  trustedCloudflarePeer: boolean;
  userId?: string;
  visitorId?: string;
  blockId?: string;
  cfRay?: string;
  cfCountry?: string;
  cfCity?: string;
  cfRegion?: string;
  endpoint: string;
  method: string;
  statusCode: number;
  durationMs: number;
  hasBearerToken: boolean;
  eventType: TrafficEventType;
  deviceType: TrafficDeviceType;
  source: string;
  sourceCategory: TrafficSourceCategory;
  medium: string;
  referrerDomain: string;
  landingPage: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmTerm: string;
  utmContent: string;
};

const trustedCloudflareMetadata = (
  req: Parameters<RequestHandler>[0],
  trusted: boolean
) => ({
  cfRay: trusted ? req.get("cf-ray") : undefined,
  cfCountry: trusted ? req.get("cf-ipcountry") : undefined,
  cfCity: trusted ? req.get("cf-ipcity") : undefined,
  cfRegion: trusted ? req.get("cf-region") || req.get("cf-region-code") : undefined,
});

const attributionFor = (
  landingPage: string | undefined,
  referrer: string | undefined
) => classifyTrafficSource({ landingPage, referrer, internalHosts: internalHosts() });

const captureSnapshot = (
  req: Parameters<RequestHandler>[0],
  res: Parameters<RequestHandler>[1],
  endpoint: string,
  durationMs: number,
  hasBearerToken: boolean
): TrafficSnapshot => {
  const remoteAddress = req.socket.remoteAddress;
  const trustedCloudflarePeer = isCloudflareAddress(remoteAddress);
  const blockId = res.locals.ipBlockId as string | undefined;
  const userAgent = req.get("user-agent");
  const userId = req.user?._id ? String(req.user._id) : undefined;
  const attribution = attributionFor(
    req.get("referer") || req.get("referrer"),
    req.get("referer") || req.get("referrer")
  );
  return {
    ip: getVerifiedClientIp(req),
    trustedCloudflarePeer,
    userId,
    visitorId: visitorIdFor(getVerifiedClientIp(req), userAgent, userId),
    blockId,
    ...trustedCloudflareMetadata(req, trustedCloudflarePeer),
    endpoint,
    method: req.method,
    statusCode: res.statusCode,
    durationMs,
    hasBearerToken,
    eventType: "api",
    deviceType: parseDeviceType(userAgent),
    ...attribution,
  };
};

const persistSnapshot = async (snapshot: TrafficSnapshot): Promise<void> => {
  const { ip, trustedCloudflarePeer, userId, blockId } = snapshot;
  const storedIp = snapshot.storeIp ?? ip;
  const parsedIp = ipaddr.isValid(storedIp) ? ipaddr.process(storedIp) : null;
  const geo = shouldEnableGeoLookup()
    ? await lookupGeo(ip, {
        countryCode: snapshot.cfCountry,
        region: snapshot.cfRegion,
        city: snapshot.cfCity,
      })
    : {
        country: "Unknown",
        countryCode: "UNKNOWN",
        region: "Unknown",
        city: "Unknown",
        geoProvider: "none" as const,
        geoLookupStatus: "unavailable" as const,
      };

  await TrafficLog.create({
    ip: storedIp,
    ipVersion:
      parsedIp instanceof ipaddr.IPv4
        ? "IPv4"
        : parsedIp instanceof ipaddr.IPv6
          ? "IPv6"
          : "Unknown",
    country: geo.country,
    countryCode: geo.countryCode,
    province: geo.region,
    region: geo.region,
    district: "Unknown",
    city: geo.city,
    asn: "Unknown",
    geoProvider: geo.geoProvider,
    geoLookupStatus: geo.geoLookupStatus,
    cfRayId:
      trustedCloudflarePeer && /^[a-z\d-]{1,64}$/i.test(snapshot.cfRay || "")
        ? snapshot.cfRay
        : undefined,
    userId,
    visitorId: snapshot.visitorId,
    eventType: snapshot.eventType,
    deviceType: snapshot.deviceType,
    source: snapshot.source,
    sourceCategory: snapshot.sourceCategory,
    medium: snapshot.medium,
    referrerDomain: snapshot.referrerDomain,
    landingPage: snapshot.landingPage,
    utmSource: snapshot.utmSource,
    utmMedium: snapshot.utmMedium,
    utmCampaign: snapshot.utmCampaign,
    utmTerm: snapshot.utmTerm,
    utmContent: snapshot.utmContent,
    endpoint: snapshot.endpoint,
    method: snapshot.method,
    statusCode: snapshot.statusCode,
    durationMs: snapshot.durationMs,
    blockId,
    blockSource: blockId ? "application" : undefined,
  });

  if (snapshot.eventType === "pageview") return;

  await Promise.all([
    IPReputation.findOneAndUpdate(
      { ip },
      {
        $setOnInsert: { ip, firstSeen: new Date() },
        $set: { lastSeen: new Date() },
        $inc: {
          totalRequests: 1,
          failedRequests: snapshot.statusCode >= 400 ? 1 : 0,
        },
      },
      { upsert: true, setDefaultsOnInsert: true }
    ),
    detectSignals({
      ip,
      userId,
      endpoint: snapshot.endpoint,
      method: snapshot.method,
      statusCode: snapshot.statusCode,
      hasBearerToken: snapshot.hasBearerToken,
    }),
  ]);
};

const logRequest = async (snapshot: TrafficSnapshot): Promise<void> => {
  await persistSnapshot(snapshot);
};

const enqueueTrafficSnapshot = (snapshot: TrafficSnapshot): void => {
  setImmediate(() => {
    enqueueAnalytics(async () => {
      try {
        await logRequest(snapshot);
      } catch (error) {
        const errorName = error instanceof Error ? error.name : "UnknownError";
        console.error(`Traffic collection failed (${errorName})`);
      }
    });
  });
};

const pageViewPath = "/api/v1/traffic/pageview";

export type PageViewBody = {
  url?: unknown;
  path?: unknown;
  referrer?: unknown;
};

export const recordPageView = (
  req: Parameters<RequestHandler>[0],
  body: PageViewBody
): void => {
  const remoteAddress = req.socket.remoteAddress;
  const trustedCloudflarePeer = isCloudflareAddress(remoteAddress);
  const userAgent = req.get("user-agent");
  const pageUrl = typeof body.url === "string" ? body.url : undefined;
  const path = typeof body.path === "string" ? body.path : undefined;
  const headerReferrer = req.get("referer") || req.get("referrer");
  const referrer = typeof body.referrer === "string" && body.referrer.trim()
    ? body.referrer
    : headerReferrer;
  const attribution = attributionFor(pageUrl || path, referrer);
  const ip = getVerifiedClientIp(req);
  const endpoint = attribution.landingPage.split("?")[0] || path || "/";
  const snapshot: TrafficSnapshot = {
    ip,
    storeIp: "unknown",
    trustedCloudflarePeer,
    userId: req.user?._id ? String(req.user._id) : undefined,
    visitorId: visitorIdFor(ip, userAgent),
    ...trustedCloudflareMetadata(req, trustedCloudflarePeer),
    endpoint: endpoint.slice(0, 180),
    method: "PAGE",
    statusCode: 204,
    durationMs: 0,
    hasBearerToken: false,
    eventType: "pageview",
    deviceType: parseDeviceType(userAgent),
    ...attribution,
  };
  enqueueTrafficSnapshot(snapshot);
};

export const trafficCollector: RequestHandler = (req, res, next) => {
  if (
    req.method === "OPTIONS" ||
    !(req.originalUrl === "/api/v1" || req.originalUrl.startsWith("/api/v1/"))
  ) {
    next();
    return;
  }

  if (req.originalUrl.split("?")[0] === pageViewPath) {
    next();
    return;
  }

  const endpoint = normalizeTrafficEndpoint(req.originalUrl);
  const start = process.hrtime.bigint();
  const hasBearerToken = req.headers.authorization?.startsWith("Bearer ") ?? false;

  res.once("finish", () => {
    if (!shouldRecordRequest(req, res)) return;
    const durationMs = Number((process.hrtime.bigint() - start) / 1_000_000n);
    // Snapshot primitives now so the queue does not retain request/response
    // objects (and their buffers) while waiting for capacity.
    const snapshot = captureSnapshot(req, res, endpoint, durationMs, hasBearerToken);
    enqueueTrafficSnapshot(snapshot);
  });

  next();
};
