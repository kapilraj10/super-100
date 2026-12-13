import { createHmac, randomUUID } from "crypto";
import { Request, RequestHandler } from "express";
import { performance } from "perf_hooks";
import {
  getVerifiedClientIp,
  isCloudflareAddress,
  isTrustedProxy,
  normalizeIp,
} from "./proxySecurity";

type RateLimitDiagnostic = {
  limiter?: string;
  scope?: "ip" | "user" | "identifier";
  reason?: "quota_exhausted" | "store_unavailable";
};

declare global {
  namespace Express {
    interface Locals {
      rateLimitDiagnostic?: RateLimitDiagnostic;
    }
  }
}

const observedRoutes = /^\/api\/v1\/(me|cee-rankers|login|refreshtoken)\/?$/i;
const cloudflareRayPattern = /^[a-f0-9]{16,32}(?:-[a-z]{3})?$/i;
const maxLogsPerMinute = 120;

export const createRateLimitDiagnostics = (
  secret: string,
  getSignedUserId: (req: Request) => string | null
): RequestHandler => {
  const enabled = process.env.RATE_LIMIT_DIAGNOSTICS?.trim().toLowerCase() === "true";
  let logMinute = -1;
  let logCounts = { errors: 0, other: 0 };

  const fingerprint = (kind: "ip" | "user", value: string): string =>
    createHmac("sha256", secret)
      .update(`rate-limit-diagnostics:${kind}:${value}`)
      .digest("hex")
      .slice(0, 32);

  return (req, res, next) => {
    if (!enabled) return next();
    const match = observedRoutes.exec(req.path);
    if (!match) return next();

    const requestId = randomUUID();
    const startedAt = performance.now();
    const diagnostic: RateLimitDiagnostic = {};
    res.locals.rateLimitDiagnostic = diagnostic;
    res.setHeader("X-Request-Id", requestId);

    res.once("finish", () => {
      const now = Date.now();
      const minute = Math.floor(now / 60_000);
      if (minute !== logMinute) {
        logMinute = minute;
        logCounts = { errors: 0, other: 0 };
      }
      const logClass =
        res.statusCode === 429 || res.statusCode >= 500 ? "errors" : "other";
      if (logCounts[logClass] >= maxLogsPerMinute) {
        if (logCounts[logClass] === maxLogsPerMinute) {
          logCounts[logClass] += 1;
          console.info(JSON.stringify({
            event: "rate_limit.diagnostics_capped",
            logClass,
            minute,
            pid: process.pid,
          }));
        }
        return;
      }
      logCounts[logClass] += 1;

      const peerIp = normalizeIp(req.socket.remoteAddress);
      const clientIp = getVerifiedClientIp(req);
      const sessionUserId = req.user?._id ? String(req.user._id) : undefined;
      const userId = sessionUserId ?? getSignedUserId(req);
      const rayId = req.get("cf-ray");
      console.info(JSON.stringify({
        event: "rate_limit.request",
        timestamp: new Date(now).toISOString(),
        requestId,
        rayId: rayId && cloudflareRayPattern.test(rayId) ? rayId : undefined,
        route: `/api/v1/${match[1].toLowerCase()}`,
        method: req.method,
        statusCode: res.statusCode,
        durationMs: Math.round(performance.now() - startedAt),
        pid: process.pid,
        limiter: diagnostic.limiter,
        scope: diagnostic.scope,
        reason: diagnostic.reason,
        limit: res.getHeader("RateLimit-Limit"),
        remaining: res.getHeader("RateLimit-Remaining"),
        resetSeconds: res.getHeader("RateLimit-Reset"),
        retryAfterSeconds: res.getHeader("Retry-After"),
        peerIsCloudflare: isCloudflareAddress(peerIp),
        peerIsTrusted: !!peerIp && isTrustedProxy(peerIp),
        resolvedIpMatchesPeer: clientIp === peerIp,
        hasForwardedFor: !!req.get("x-forwarded-for"),
        hasCloudflareConnectingIp: !!req.get("cf-connecting-ip"),
        peerIpHash: peerIp ? fingerprint("ip", peerIp) : undefined,
        clientIpHash: clientIp !== "unknown" ? fingerprint("ip", clientIp) : undefined,
        userHash: userId ? fingerprint("user", userId) : undefined,
        userIdentity: sessionUserId ? "session" : userId ? "signed_token" : undefined,
      }));
    });

    next();
  };
};
