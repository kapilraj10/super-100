import { Request, Response, NextFunction } from "express";
import mongoose from "mongoose";
import ipaddr from "ipaddr.js";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import AdminSecurityAudit from "../models/adminSecurityAudit.model";
import IPBlock, { IIPBlock } from "../models/ipBlock.model";
import IPReputation from "../models/ipReputation.model";
import SecurityEvent, { SECURITY_EVENT_TYPES } from "../models/securityEvent.model";
import TrafficLog from "../models/trafficLog.model";
import ErrorHandler from "../utils/ErrorHandler";
import { getProcessMetrics } from "../utils/processMetrics";
import { getAnalyticsCache, setAnalyticsCache } from "../utils/analyticsCache";
import { getVerifiedClientIp } from "../utils/proxySecurity";
import { recordPageView } from "../middleware/trafficCollector";
import {
  addBlockToRedis,
  assertBlockDoesNotIncludeAdmin,
  findMatchingIPBlock,
  parseBlockNetwork,
  removeBlockFromRedis,
} from "../utils/ipBlock";

const TIMEZONE = "Asia/Kathmandu";
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 90;
const visitorKeyExpression = {
  $ifNull: ["$visitorId", { $ifNull: ["$ip", "unknown"] }],
};
const countryNameCache = new Map<string, string>();
const countryDisplay = (code: string | undefined): string => {
  const normalized = (code || "").trim().toUpperCase();
  if (!normalized || normalized === "UNKNOWN") return "Unknown";
  if (!/^[A-Z]{2}$/.test(normalized)) return code || "Unknown";
  const cached = countryNameCache.get(normalized);
  if (cached) return cached;
  try {
    const display = new Intl.DisplayNames(["en"], { type: "region" }).of(normalized);
    const value = display || normalized;
    countryNameCache.set(normalized, value);
    return value;
  } catch {
    countryNameCache.set(normalized, normalized);
    return normalized;
  }
};

const queryString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const positiveInt = (
  value: unknown,
  fallback: number,
  maximum: number
): number => {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new ErrorHandler(`Value must be an integer from 1 to ${maximum}`, 400);
  }
  return parsed;
};

const dateRange = (req: Request): { from: Date; to: Date } => {
  const now = new Date();
  const toValue = queryString(req.query.to);
  const fromValue = queryString(req.query.from);
  const to = toValue ? new Date(toValue) : now;
  const from = fromValue
    ? new Date(fromValue)
    : new Date(to.getTime() - 7 * DAY_MS);
  if (
    Number.isNaN(from.getTime()) ||
    Number.isNaN(to.getTime()) ||
    from > to ||
    to.getTime() - from.getTime() > MAX_RANGE_DAYS * DAY_MS
  ) {
    throw new ErrorHandler("Provide a valid date range of at most 90 days", 400);
  }
  return { from, to };
};

const dateFilter = ({ from, to }: { from: Date; to: Date }) => ({
  createdAt: { $gte: from, $lte: to },
});

// Mongoose 7's pipeline types predate MongoDB 7's $percentile accumulator.
const routePercentileGroup = {
  $group: {
    _id: { endpoint: "$endpoint", method: "$method" },
    count: { $sum: 1 },
    meanDurationMs: { $avg: "$durationMs" },
    percentiles: {
      $percentile: {
        input: "$durationMs",
        p: [0.5, 0.95, 0.99],
        method: "approximate",
      },
    },
    clientErrors: {
      $sum: {
        $cond: [
          {
            $and: [
              { $gte: ["$statusCode", 400] },
              { $lt: ["$statusCode", 500] },
            ],
          },
          1,
          0,
        ],
      },
    },
    serverErrors: {
      $sum: {
        $cond: [
          {
            $and: [
              { $gte: ["$statusCode", 500] },
              { $lt: ["$statusCode", 600] },
            ],
          },
          1,
          0,
        ],
      },
    },
  },
} as unknown as mongoose.PipelineStage.Group;

const pagination = (req: Request) => {
  const page = positiveInt(req.query.page, 1, 1_000_000);
  const limit = positiveInt(req.query.limit, 25, 100);
  return { page, limit, skip: (page - 1) * limit };
};

const sendError = (
  next: NextFunction,
  message: string,
  error?: unknown,
  statusCode = 500
) => {
  if (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`Traffic console operation failed (${errorName})`);
  }
  next(new ErrorHandler(message, statusCode));
};

export const getTrafficOverview = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const range = dateRange(req);
      const filterParts: Record<string, unknown>[] = [];
      const country = queryString(req.query.country)?.trim().toUpperCase();
      const city = queryString(req.query.city)?.trim().slice(0, 100);
      const source = queryString(req.query.source)?.trim().toLowerCase();
      const category = queryString(req.query.category)?.trim().toLowerCase();
      const deviceType = queryString(req.query.deviceType)?.trim().toLowerCase();
      if (country) {
        if (country !== "UNKNOWN" && !/^[A-Z]{2}$/.test(country)) throw new ErrorHandler("Invalid country", 400);
        filterParts.push(country === "UNKNOWN"
          ? { $or: [{ countryCode: "UNKNOWN" }, { countryCode: { $exists: false } }, { country: "Unknown" }] }
          : { countryCode: country });
      }
      if (city) filterParts.push({ city });
      const campaign = queryString(req.query.campaign)?.trim().slice(0, 120);
      if (campaign) filterParts.push({ utmCampaign: campaign });
      const search = queryString(req.query.search)?.trim().slice(0, 80);
      if (search) {
        const safeSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        filterParts.push({ $or: [
          { city: new RegExp(safeSearch, "i") },
          { region: new RegExp(safeSearch, "i") },
          { country: new RegExp(safeSearch, "i") },
          { countryCode: new RegExp(safeSearch, "i") },
        ] });
      }
      if (source) {
        if (!/^(direct|internal|google|bing|duckduckgo|yahoo|baidu|yandex|ecosia|facebook|instagram|tiktok|youtube|linkedin|twitter|pinterest|reddit|threads|whatsapp|email|referral|campaign|unknown)$/.test(source)) throw new ErrorHandler("Invalid traffic source", 400);
        filterParts.push({ source });
      }
      if (category) {
        if (!/^(direct|internal|organic_search|social|email|paid|campaign|referral|unknown)$/.test(category)) throw new ErrorHandler("Invalid traffic category", 400);
        filterParts.push({ sourceCategory: category });
      }
      if (deviceType) {
        if (!/^(desktop|mobile|tablet|bot|unknown)$/.test(deviceType)) throw new ErrorHandler("Invalid device type", 400);
        filterParts.push({ deviceType });
      }
      const match: Record<string, unknown> = dateFilter(range);
      if (filterParts.length) match.$and = filterParts;
      const cacheKey = `overview:${JSON.stringify({ from: range.from.toISOString(), to: range.to.toISOString(), country, city, source, category, deviceType, campaign, search })}`;
      const cached = getAnalyticsCache<Record<string, unknown>>(cacheKey);
      if (cached) return res.status(200).json(cached);
      const timelineFormat =
        range.to.getTime() - range.from.getTime() <= DAY_MS
          ? "%Y-%m-%d %H:%M"
          : "%Y-%m-%d";
      const [result] = await TrafficLog.aggregate([
        { $match: match },
        {
          $facet: {
            totals: [
              {
                $group: {
                  _id: null,
                  requests: { $sum: 1 },
                  pageViews: {
                    $sum: { $cond: [{ $eq: ["$eventType", "pageview"] }, 1, 0] },
                  },
                  failedRequests: {
                    $sum: { $cond: [{ $gte: ["$statusCode", 400] }, 1, 0] },
                  },
                  blockedRequests: {
                    $sum: { $cond: [{ $ifNull: ["$blockId", false] }, 1, 0] },
                  },
                  unique: { $addToSet: visitorKeyExpression },
                  averageDurationMs: { $avg: "$durationMs" },
                },
              },
            ],
            uniqueIps: [
              { $match: { eventType: { $ne: "pageview" } } },
              { $group: { _id: "$ip" } },
              { $count: "count" },
            ],
            timeline: [
              {
                $group: {
                  _id: {
                    $dateToString: {
                      format: timelineFormat,
                      date: "$createdAt",
                      timezone: TIMEZONE,
                    },
                  },
                  requests: { $sum: 1 },
                  pageViews: {
                    $sum: { $cond: [{ $eq: ["$eventType", "pageview"] }, 1, 0] },
                  },
                  uniqueIps: { $addToSet: "$ip" },
                  unique: { $addToSet: visitorKeyExpression },
                },
              },
              {
                $project: {
                  date: "$_id",
                  requests: 1,
                  pageViews: 1,
                  uniqueIps: { $size: "$uniqueIps" },
                  uniqueVisitors: { $size: "$unique" },
                  _id: 0,
                },
              },
              { $sort: { date: 1 } },
            ],
            countries: [
              {
                $group: {
                  _id: { $ifNull: ["$countryCode", { $ifNull: ["$country", "UNKNOWN"] }] },
                  requests: { $sum: 1 },
                  pageViews: {
                    $sum: { $cond: [{ $eq: ["$eventType", "pageview"] }, 1, 0] },
                  },
                  unique: { $addToSet: visitorKeyExpression },
                },
              },
              { $sort: { requests: -1 } },
              { $limit: 20 },
              {
                $project: {
                  countryCode: "$_id",
                  requests: 1,
                  pageViews: 1,
                  uniqueVisitors: { $size: "$unique" },
                  _id: 0,
                },
              },
            ],
            devices: [
              {
                $group: {
                  _id: { $ifNull: ["$deviceType", "unknown"] },
                  visits: { $sum: 1 },
                },
              },
              { $sort: { visits: -1 } },
              { $project: { deviceType: "$_id", visits: 1, _id: 0 } },
            ],
            endpoints: [
              { $match: { eventType: { $ne: "pageview" } } },
              { $group: { _id: "$endpoint", requests: { $sum: 1 } } },
              { $sort: { requests: -1 } },
              { $limit: 10 },
              { $project: { endpoint: "$_id", requests: 1, _id: 0 } },
            ],
            routeLatencies: [
              { $match: { eventType: { $ne: "pageview" } } },
              routePercentileGroup,
              {
                $sort: {
                  count: -1,
                  "_id.endpoint": 1,
                  "_id.method": 1,
                },
              },
            ],
            routeStatuses: [
              { $match: { eventType: { $ne: "pageview" } } },
              {
                $group: {
                  _id: {
                    endpoint: "$endpoint",
                    method: "$method",
                    statusCode: "$statusCode",
                  },
                  count: { $sum: 1 },
                },
              },
              {
                $group: {
                  _id: { endpoint: "$_id.endpoint", method: "$_id.method" },
                  statusCodes: {
                    $push: {
                      k: { $toString: "$_id.statusCode" },
                      v: "$count",
                    },
                  },
                },
              },
              {
                $project: {
                  _id: 0,
                  endpoint: "$_id.endpoint",
                  method: "$_id.method",
                  statusCodes: { $arrayToObject: "$statusCodes" },
                },
              },
            ],
            statuses: [
              { $match: { eventType: { $ne: "pageview" } } },
              { $group: { _id: "$statusCode", requests: { $sum: 1 } } },
              { $sort: { _id: 1 } },
              { $project: { statusCode: "$_id", requests: 1, _id: 0 } },
            ],
          },
        },
      ]);

      const totals = result?.totals?.[0] ?? {};
      const routeStatuses = new Map(
        (result?.routeStatuses ?? []).map(
          (item: {
            endpoint: string;
            method: string;
            statusCodes: Record<string, number>;
          }) => [`${item.method}\u0000${item.endpoint}`, item.statusCodes]
        )
      );
      const routeMetrics = (result?.routeLatencies ?? []).map(
        (item: {
          _id: { endpoint: string; method: string };
          count: number;
          meanDurationMs: number;
          percentiles: number[];
          clientErrors: number;
          serverErrors: number;
        }) => {
          const key = `${item._id.method}\u0000${item._id.endpoint}`;
          const percentile = (index: number) => {
            const value = item.percentiles?.[index];
            return Number.isFinite(value)
              ? Math.round(value * 100) / 100
              : null;
          };

          return {
            endpoint: item._id.endpoint,
            method: item._id.method,
            count: item.count,
            meanDurationMs: Math.round(item.meanDurationMs * 100) / 100,
            p50DurationMs: percentile(0),
            p95DurationMs: percentile(1),
            p99DurationMs: percentile(2),
            statusGroups: {
              "4xx": item.clientErrors,
              "5xx": item.serverErrors,
            },
            statusCodes: routeStatuses.get(key) ?? {},
          };
        }
      );
      const payload = {
        success: true,
        timezone: TIMEZONE,
        range: { from: range.from, to: range.to },
        totals: {
          requests: totals.requests ?? 0,
          pageViews: totals.pageViews ?? 0,
          uniqueIps: result?.uniqueIps?.[0]?.count ?? 0,
          uniqueVisitors: totals.unique?.length ?? 0,
          failedRequests: totals.failedRequests ?? 0,
          blockedRequests: totals.blockedRequests ?? 0,
          averageDurationMs: Math.round(totals.averageDurationMs ?? 0),
        },
        timeline: result?.timeline ?? [],
        countries: (result?.countries ?? []).map((item: any) => ({
          ...item,
          country: countryDisplay(item.countryCode),
        })),
        devices: result?.devices ?? [],
        topEndpoints: result?.endpoints ?? [],
        statuses: result?.statuses ?? [],
        routeMetrics,
        processMetrics: getProcessMetrics(),
      };
      setAnalyticsCache(cacheKey, payload);
      res.status(200).json(payload);
    } catch (error) {
      if (error instanceof ErrorHandler) return next(error);
      sendError(next, "Unable to load traffic analytics", error);
    }
  }
);

export const getTrafficIps = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const range = dateRange(req);
      const { page, limit, skip } = pagination(req);
      const rawSearch = queryString(req.query.ip);
      let match: Record<string, unknown> = dateFilter(range);
      if (rawSearch) {
        if (!ipaddr.isValid(rawSearch)) {
          throw new ErrorHandler("Search must be a valid IP address", 400);
        }
        match = { ...match, ip: ipaddr.process(rawSearch).toString() };
      }

      const apiMatch = { ...match, eventType: { $ne: "pageview" } };
      const [ips, totalResult] = await Promise.all([
        TrafficLog.aggregate([
          { $match: apiMatch },
          {
            $group: {
              _id: "$ip",
              requests: { $sum: 1 },
              failedRequests: {
                $sum: { $cond: [{ $gte: ["$statusCode", 400] }, 1, 0] },
              },
              lastSeen: { $max: "$createdAt" },
            },
          },
          { $sort: { lastSeen: -1 } },
          { $skip: skip },
          { $limit: limit },
        ]),
        TrafficLog.aggregate([
          { $match: apiMatch },
          { $group: { _id: "$ip" } },
          { $count: "total" },
        ]),
      ]);
      const addresses = ips.map((item: { _id: string }) => item._id);
      const reputations = await IPReputation.find({ ip: { $in: addresses } })
        .select("ip riskScore riskLevel")
        .lean();
      const reputationByIp = new Map(
        reputations.map((item) => [item.ip, item])
      );
      const rows = ips.map((item: Record<string, any>) => ({
        ip: item._id,
        requests: item.requests,
        failedRequests: item.failedRequests,
        lastSeen: item.lastSeen,
        reputation: reputationByIp.get(item._id) ?? null,
      }));
      const total = totalResult[0]?.total ?? 0;
      res.status(200).json({
        success: true,
        ips: rows,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
        range,
      });
    } catch (error) {
      if (error instanceof ErrorHandler) return next(error);
      sendError(next, "Unable to load IP traffic", error);
    }
  }
);

export const getTrafficIpDetails = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!ipaddr.isValid(req.params.ip)) {
        throw new ErrorHandler("Invalid IP address", 400);
      }
      const ip = ipaddr.process(req.params.ip).toString();
      const range = dateRange(req);
      const [reputation, recentRequests, blockId] = await Promise.all([
        IPReputation.findOne({ ip }).lean(),
        TrafficLog.find({ ...dateFilter(range), ip, eventType: { $ne: "pageview" } })
          .sort({ createdAt: -1 })
          .limit(50)
          .select("-_id -__v")
          .lean(),
        findMatchingIPBlock(ip),
      ]);
      const activeBlock = blockId ? await IPBlock.findById(blockId).lean() : null;
      res.status(200).json({
        success: true,
        ip,
        reputation,
        activeBlock,
        recentRequests,
        range,
      });
    } catch (error) {
      if (error instanceof ErrorHandler) return next(error);
      sendError(next, "Unable to load IP details", error);
    }
  }
);

export const getSecurityEvents = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const range = dateRange(req);
      const { page, limit, skip } = pagination(req);
      const filter: Record<string, unknown> = dateFilter(range);
      const eventType = queryString(req.query.eventType);
      const severity = queryString(req.query.severity);
      if (eventType) {
        if (!(SECURITY_EVENT_TYPES as readonly string[]).includes(eventType)) {
          throw new ErrorHandler("Invalid security event type", 400);
        }
        filter.eventType = eventType;
      }
      if (severity) {
        if (!["LOW", "MEDIUM", "HIGH", "CRITICAL"].includes(severity)) {
          throw new ErrorHandler("Invalid severity", 400);
        }
        filter.severity = severity;
      }
      const [events, total] = await Promise.all([
        SecurityEvent.find(filter)
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .select("-__v")
          .lean(),
        SecurityEvent.countDocuments(filter),
      ]);
      res.status(200).json({
        success: true,
        events,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
        range,
      });
    } catch (error) {
      if (error instanceof ErrorHandler) return next(error);
      sendError(next, "Unable to load security events", error);
    }
  }
);

export const getIpBlocks = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { page, limit, skip } = pagination(req);
      const active = queryString(req.query.active);
      const filter: Record<string, unknown> = {};
      if (active === "true") {
        filter.active = true;
        filter.$or = [
          { expiresAt: { $exists: false } },
          { expiresAt: { $gt: new Date() } },
        ];
      } else if (active === "false") {
        filter.$or = [
          { active: false },
          { active: true, expiresAt: { $lte: new Date() } },
        ];
      } else if (active !== undefined) {
        throw new ErrorHandler("active must be true or false", 400);
      }
      const [blocks, total] = await Promise.all([
        IPBlock.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
        IPBlock.countDocuments(filter),
      ]);
      res.status(200).json({
        success: true,
        blocks,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      });
    } catch (error) {
      if (error instanceof ErrorHandler) return next(error);
      sendError(next, "Unable to load IP blocks", error);
    }
  }
);

export const createIpBlock = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    let block: IIPBlock | null = null;
    let network: ReturnType<typeof parseBlockNetwork> | null = null;
    try {
      try {
        network = parseBlockNetwork(req.body?.cidr);
      } catch (error) {
        throw new ErrorHandler(
          error instanceof Error ? error.message : "Invalid IP range",
          400
        );
      }
      const reason =
        typeof req.body?.reason === "string" ? req.body.reason.trim() : "";
      if (!reason || reason.length > 240) {
        throw new ErrorHandler("Reason must contain 1 to 240 characters", 400);
      }
      const hours = req.body?.expiresInHours;
      let expiresAt: Date | undefined;
      let ttlSeconds: number | undefined;
      if (hours !== undefined && hours !== null && hours !== "") {
        const parsedHours = Number(hours);
        if (
          !Number.isSafeInteger(parsedHours) ||
          parsedHours < 1 ||
          parsedHours > 8760
        ) {
          throw new ErrorHandler(
            "Expiration must be an integer from 1 to 8760 hours",
            400
          );
        }
        ttlSeconds = parsedHours * 60 * 60;
        expiresAt = new Date(Date.now() + ttlSeconds * 1000);
      }

      const adminId = req.user?._id ? String(req.user._id) : "";
      if (!adminId) throw new ErrorHandler("Admin identity is unavailable", 401);
      try {
        assertBlockDoesNotIncludeAdmin(network, getVerifiedClientIp(req));
      } catch (error) {
        throw new ErrorHandler(
          error instanceof Error ? error.message : "IP block was rejected",
          400
        );
      }

      const existing = await IPBlock.findOne({
        cidr: network.cidr,
        active: true,
      });
      if (existing && (!existing.expiresAt || existing.expiresAt > new Date())) {
        throw new ErrorHandler("This range is already blocked", 409);
      }
      if (existing) {
        existing.active = false;
        await existing.save();
      }

      block = await IPBlock.create({
        cidr: network.cidr,
        ipVersion: network.ipVersion,
        reason,
        createdBy: adminId,
        expiresAt,
        active: true,
      });
      await addBlockToRedis(String(block._id), network, ttlSeconds);
      await AdminSecurityAudit.create({
        action: "IP_BLOCKED",
        adminId,
        clientIp: getVerifiedClientIp(req),
        blockId: String(block._id),
        cidr: network.cidr,
        reason,
      });
      res.status(201).json({ success: true, block });
    } catch (error) {
      if (block && network) {
        try {
          await removeBlockFromRedis(network);
          await IPBlock.updateOne({ _id: block._id }, { $set: { active: false } });
        } catch (rollbackError) {
          const errorName =
            rollbackError instanceof Error ? rollbackError.name : "UnknownError";
          console.error(`IP block rollback failed (${errorName})`);
        }
      }
      if (error instanceof ErrorHandler) return next(error);
      if ((error as { code?: number })?.code === 11000) {
        return next(new ErrorHandler("This range is already blocked", 409));
      }
      sendError(next, "Unable to create IP block", error, 503);
    }
  }
);

export const removeIpBlock = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const block = await IPBlock.findOne({ _id: req.params.id, active: true });
      if (!block) throw new ErrorHandler("Active IP block not found", 404);
      const network = parseBlockNetwork(block.cidr);
      const adminId = req.user?._id ? String(req.user._id) : "";
      if (!adminId) throw new ErrorHandler("Admin identity is unavailable", 401);

      try {
        await removeBlockFromRedis(network);
        block.active = false;
        await block.save();
        await AdminSecurityAudit.create({
          action: "IP_UNBLOCKED",
          adminId,
          clientIp: getVerifiedClientIp(req),
          blockId: String(block._id),
          cidr: block.cidr,
          reason: block.reason,
        });
      } catch (operationError) {
        block.active = true;
        await block.save();
        const remainingSeconds = block.expiresAt
          ? Math.floor((block.expiresAt.getTime() - Date.now()) / 1000)
          : undefined;
        if (remainingSeconds === undefined || remainingSeconds > 0) {
          await addBlockToRedis(String(block._id), network, remainingSeconds);
        }
        throw operationError;
      }
      res.status(200).json({ success: true, block });
    } catch (error) {
      if (error instanceof ErrorHandler) return next(error);
      sendError(next, "Unable to remove IP block", error, 503);
    }
  }
);

export const recordTrafficPageView = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      recordPageView(req, req.body ?? {});
      res.status(202).json({ success: true });
    } catch (error) {
      // Page-view collection is best effort and must never break the site.
      sendError(next, "Unable to record page view", error);
    }
  }
);

export const getAdminSecurityAudit = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { page, limit, skip } = pagination(req);
      const [entries, total] = await Promise.all([
        AdminSecurityAudit.find({})
          .sort({ createdAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        AdminSecurityAudit.countDocuments({}),
      ]);
      res.status(200).json({
        success: true,
        entries,
        pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      });
    } catch (error) {
      sendError(next, "Unable to load security audit history", error);
    }
  }
);
