import { createHmac } from "crypto";
import { RequestHandler } from "express";
import SecurityEvent from "../models/securityEvent.model";
import ErrorHandler from "../utils/ErrorHandler";
import { getVerifiedClientIp } from "../utils/proxySecurity";
import { riskWindowSeconds } from "./trafficCollector";
import {
  ensureActiveIPBlocksLoaded,
  findMatchingIPBlock,
} from "../utils/ipBlock";
import { redis } from "../utils/redis";

const eventHashSecret =
  process.env.RATE_LIMIT_HASH_SECRET || process.env.ACCESS_TOKEN;
if (!eventHashSecret) {
  throw new Error("ACCESS_TOKEN must be configured for blocked-IP audit hashing");
}

export const ipBlockEnforcement: RequestHandler = async (req, res, next) => {
  if (!(req.originalUrl === "/api/v1" || req.originalUrl.startsWith("/api/v1/"))) {
    next();
    return;
  }
  if (req.method === "OPTIONS") {
    next();
    return;
  }

  try {
    await ensureActiveIPBlocksLoaded();
    const blockId = await findMatchingIPBlock(getVerifiedClientIp(req));
    if (!blockId) {
      next();
      return;
    }

    res.locals.ipBlockId = blockId;
    const ip = getVerifiedClientIp(req);
    const ipHash = createHmac("sha256", eventHashSecret).update(ip).digest("hex");
    const eventKey = `super100:security-event-dedupe:v1:${ipHash}:IP_BLOCKED:${blockId}`;
    void redis
      .set(eventKey, "1", "EX", riskWindowSeconds, "NX")
      .then((accepted) => {
        if (accepted !== "OK") return;
        return SecurityEvent.create({
          eventType: "IP_BLOCKED",
          severity: "HIGH",
          ip,
          endpoint: req.path.slice(0, 180),
          method: req.method,
          statusCode: 403,
          description: "Request denied by an active application IP block",
          source: "application",
        });
      })
      .catch((error: unknown) => {
        const errorName = error instanceof Error ? error.name : "UnknownError";
        console.error(`Blocked request audit failed (${errorName})`);
      });

    res.status(403).json({
      success: false,
      message: "Access denied",
      code: "IP_BLOCKED",
    });
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`IP block lookup unavailable (${errorName})`);
    next(new ErrorHandler("Request protection is temporarily unavailable", 503));
  }
};
