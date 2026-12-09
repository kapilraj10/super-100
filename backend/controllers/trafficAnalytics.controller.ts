import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import TrafficLog from "../models/trafficLog.model";
import ErrorHandler from "../utils/ErrorHandler";
import {
  getAnalyticsCache,
  setAnalyticsCache,
} from "../utils/analyticsCache";

const TIMEZONE = "Asia/Kathmandu";
const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_RANGE_DAYS = 90;

const SOURCE_VALUES = new Set([
  "direct",
  "internal",
  "google",
  "bing",
  "duckduckgo",
  "yahoo",
  "baidu",
  "yandex",
  "ecosia",
  "facebook",
  "instagram",
  "tiktok",
  "youtube",
  "linkedin",
  "twitter",
  "pinterest",
  "reddit",
  "threads",
  "whatsapp",
  "email",
  "referral",
  "campaign",
  "unknown",
]);
const CATEGORY_VALUES = new Set([
  "direct",
  "internal",
  "organic_search",
  "social",
  "email",
  "paid",
  "campaign",
  "referral",
  "unknown",
]);
const DEVICE_VALUES = new Set(["desktop", "mobile", "tablet", "bot", "unknown"]);

const queryString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const positiveInt = (value: unknown, fallback: number, maximum: number): number => {
  if (value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > maximum) {
    throw new ErrorHandler(`Value must be an integer from 1 to ${maximum}`, 400);
  }
  return parsed;
};

const pagination = (req: Request) => {
  const page = positiveInt(req.query.page, 1, 1_000_000);
  const limit = positiveInt(req.query.limit, 25, 100);
  return { page, limit, skip: (page - 1) * limit };
};

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const rangeFor = (req: Request): { from: Date; to: Date } => {
  const now = new Date();
  const to = queryString(req.query.to) ? new Date(String(req.query.to)) : now;
  const from = queryString(req.query.from)
    ? new Date(String(req.query.from))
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

const previousRange = ({ from, to }: { from: Date; to: Date }) => {
  const duration = Math.max(1, to.getTime() - from.getTime());
  return {
    from: new Date(from.getTime() - duration),
    to: new Date(from.getTime() - 1),
  };
};

const dateFilter = ({ from, to }: { from: Date; to: Date }) => ({
  createdAt: { $gte: from, $lte: to },
});

const countryKeyExpression = {
  $ifNull: ["$countryCode", { $ifNull: ["$country", "UNKNOWN"] }],
};
const visitorKeyExpression = {
  $ifNull: ["$visitorId", { $ifNull: ["$ip", "unknown"] }],
};
const pageViewExpression = {
  $cond: [{ $eq: ["$eventType", "pageview"] }, 1, 0],
};

const countryKeysExpr = {
  $cond: [
    { $eq: [countryKeyExpression, "Unknown"] },
    "UNKNOWN",
    countryKeyExpression,
  ],
};

const countryNameCache = new Map<string, string>();
const countryLabel = (code: string | undefined, storedName?: string): string => {
  const normalized = (code || "").trim().toUpperCase();
  if (!normalized || normalized === "UNKNOWN") return "Unknown";
  if (!/^[A-Z]{2}$/.test(normalized)) return storedName || code || "Unknown";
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

const percent = (value: number, total: number): number =>
  total > 0 ? Math.round((value / total) * 10000) / 100 : 0;

const changePercent = (current: number, previous: number): number | null => {
  if (!Number.isFinite(previous) || previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 10000) / 100;
};

const optionalCountry = (req: Request): string | undefined => {
  const raw = queryString(req.query.country) || queryString(req.query.countryCode);
  if (!raw) return undefined;
  const value = raw.trim().toUpperCase();
  if (value === "UNKNOWN" || /^[A-Z]{2}$/.test(value)) return value;
  throw new ErrorHandler("Country must be a two-letter code or UNKNOWN", 400);
};

const optionalSource = (req: Request): string | undefined => {
  const raw = queryString(req.query.source);
  if (!raw) return undefined;
  const value = raw.trim().toLowerCase();
  if (!SOURCE_VALUES.has(value)) throw new ErrorHandler("Invalid traffic source", 400);
  return value;
};

const optionalCategory = (req: Request): string | undefined => {
  const raw = queryString(req.query.category) || queryString(req.query.sourceCategory);
  if (!raw) return undefined;
  const value = raw.trim().toLowerCase();
  if (!CATEGORY_VALUES.has(value)) throw new ErrorHandler("Invalid source category", 400);
  return value;
};

const optionalDevice = (req: Request): string | undefined => {
  const raw = queryString(req.query.deviceType) || queryString(req.query.device);
  if (!raw) return undefined;
  const value = raw.trim().toLowerCase();
  if (!DEVICE_VALUES.has(value)) throw new ErrorHandler("Invalid device type", 400);
  return value;
};

const optionalCampaign = (req: Request): string | undefined => {
  const raw = queryString(req.query.campaign);
  if (!raw) return undefined;
  const value = raw.trim().slice(0, 120);
  return value || undefined;
};

const optionalCity = (req: Request): string | undefined => {
  const raw = queryString(req.query.city);
  if (!raw) return undefined;
  const value = raw.trim().slice(0, 100);
  if (!value) return undefined;
  return value;
};

const searchTerm = (req: Request): string | undefined => {
  const raw = queryString(req.query.search) || queryString(req.query.q);
  if (!raw) return undefined;
  const value = raw.trim().slice(0, 80);
  if (!value) return undefined;
  return value;
};

const countryFilter = (code: string): Record<string, unknown> => ({
  $or: [{ countryCode: code }, { country: code }],
});

const matchesCountry = (value: string): Record<string, unknown> =>
  codeMatchesExpression(value);

const codeMatchesExpression = (code: string): Record<string, unknown> => ({
  $expr: { $eq: [countryKeysExpr, code] },
});

const baseMatch = (req: Request, range: { from: Date; to: Date }) => {
  const and: Record<string, unknown>[] = [];
  const country = optionalCountry(req);
  const source = optionalSource(req);
  const category = optionalCategory(req);
  const device = optionalDevice(req);
  const city = optionalCity(req);
  const campaign = optionalCampaign(req);
  const search = searchTerm(req);
  if (country) and.push(country === "UNKNOWN" ? matchesCountry("UNKNOWN") : countryFilter(country));
  if (source) and.push({ source });
  if (category) and.push({ sourceCategory: category });
  if (device) and.push({ deviceType: device });
  if (city) and.push({ city });
  if (campaign) and.push({ utmCampaign: campaign });
  if (search) {
    const regex = new RegExp(escapeRegex(search), "i");
    and.push({
      $or: [{ city: regex }, { region: regex }, { country: regex }, { countryCode: regex }],
    });
  }
  const match: Record<string, unknown> = dateFilter(range);
  if (and.length) match.$and = and;
  return match;
};

const cacheKeys = (req: Request, range: { from: Date; to: Date }, page: number, limit: number, extra: Record<string, unknown> = {}) =>
  JSON.stringify({
    from: range.from.toISOString(),
    to: range.to.toISOString(),
    page,
    limit,
    country: optionalCountry(req),
    source: optionalSource(req),
    category: optionalCategory(req),
    device: optionalDevice(req),
    city: optionalCity(req),
    campaign: optionalCampaign(req),
    search: searchTerm(req),
    ...extra,
  });

const acquireCache = <T>(key: string): T | null => getAnalyticsCache<T>(key);
const storeCache = (key: string, value: unknown): void => setAnalyticsCache(key, value);

const safeNumber = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

const sendFailure = (
  next: NextFunction,
  message: string,
  error?: unknown,
  statusCode = 500
) => {
  if (error) {
    const errorName = error instanceof Error ? error.name : "UnknownError";
    console.error(`Traffic analytics operation failed (${errorName})`);
  }
  next(new ErrorHandler(message, statusCode));
};

const previousMap = (rows: Array<Record<string, any>>, keyFn: (row: any) => string) =>
  new Map(rows.map((row) => [keyFn(row), safeNumber(row.visits)]));

export const getTrafficGeographyCountries = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const range = rangeFor(req);
      const previous = previousRange(range);
      const { page, limit, skip } = pagination(req);
      const cacheKey = `geo:countries:${cacheKeys(req, range, page, limit, {
        previous: previous.from.toISOString(),
      })}`;
      const cached = acquireCache<Record<string, unknown>>(cacheKey);
      if (cached) return res.status(200).json(cached);

      const match = baseMatch(req, range);
      const previousMatch = { ...baseMatch(req, previous), createdAt: dateFilter(previous).createdAt };
      const [result, previousRows, cityRows] = await Promise.all([
        TrafficLog.aggregate<any>([
          { $match: match },
          {
            $facet: {
              rows: [
                {
                  $group: {
                    _id: countryKeyExpression,
                    country: { $first: { $ifNull: ["$country", "Unknown"] } },
                    visits: { $sum: 1 },
                    pageViews: { $sum: pageViewExpression },
                    unique: { $addToSet: visitorKeyExpression },
                  },
                },
                {
                  $project: {
                    country: 1,
                    visits: 1,
                    pageViews: 1,
                    uniqueVisitors: { $size: "$unique" },
                  },
                },
                { $sort: { visits: -1, _id: 1 } },
                { $skip: skip },
                { $limit: limit },
              ],
              totals: [
                {
                  $group: {
                    _id: null,
                    visits: { $sum: 1 },
                    pageViews: { $sum: pageViewExpression },
                    unique: { $addToSet: visitorKeyExpression },
                    countries: { $addToSet: countryKeyExpression },
                  },
                },
                {
                  $project: {
                    visits: 1,
                    pageViews: 1,
                    uniqueVisitors: { $size: "$unique" },
                    countries: { $size: "$countries" },
                  },
                },
              ],
            },
          },
        ]),
        TrafficLog.aggregate<any>([
          { $match: previousMatch },
          {
            $group: {
              _id: countryKeyExpression,
              visits: { $sum: 1 },
            },
          },
        ]),
        TrafficLog.aggregate<any>([
          { $match: match },
          {
            $group: {
              _id: { country: countryKeyExpression, city: { $ifNull: ["$city", "Unknown"] } },
              visits: { $sum: 1 },
            },
          },
          { $sort: { visits: -1 } },
        ]),
      ]);

      const totals = result[0]?.totals?.[0] ?? {};
      const previousByCountry = previousMap(previousRows, (row) => String(row._id ?? "UNKNOWN"));
      const citiesByCountry = new Map<string, Array<{ city: string; visits: number }>>();
      for (const row of cityRows) {
        const key = String(row._id?.country ?? "UNKNOWN");
        const list = citiesByCountry.get(key) ?? [];
        if (list.length < 3) {
          list.push({ city: String(row._id?.city ?? "Unknown"), visits: safeNumber(row.visits) });
          citiesByCountry.set(key, list);
        }
      }
      const totalVisits = safeNumber(totals.visits);
      const rows = (result[0]?.rows ?? []).map((row: any) => {
        const code = String(row._id ?? "UNKNOWN");
        return {
          countryCode: /^[A-Z]{2}$/.test(code) ? code : code === "UNKNOWN" ? "UNKNOWN" : code,
          country: countryLabel(code, String(row.country ?? "")),
          visits: safeNumber(row.visits),
          pageViews: safeNumber(row.pageViews),
          uniqueVisitors: safeNumber(row.uniqueVisitors),
          percentage: percent(safeNumber(row.visits), totalVisits),
          changePercent: changePercent(
            safeNumber(row.visits),
            previousByCountry.get(code) ?? 0
          ),
          topCities: citiesByCountry.get(code) ?? [],
        };
      });
      const pages = Math.ceil(safeNumber(totals.countries) / limit);
      const payload = {
        success: true,
        timezone: TIMEZONE,
        range,
        previousRange: previous,
        rows,
        geography: result[0]?.rows ?? [],
        totals: {
          visits: totalVisits,
          pageViews: safeNumber(totals.pageViews),
          uniqueVisitors: safeNumber(totals.uniqueVisitors),
          countries: safeNumber(totals.countries),
        },
        pagination: { page, limit, total: safeNumber(totals.countries), pages },
      };
      storeCache(cacheKey, payload);
      res.status(200).json(payload);
    } catch (error) {
      if (error instanceof ErrorHandler) return next(error);
      sendFailure(next, "Unable to load country analytics", error);
    }
  }
);

export const getTrafficGeographyCities = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const range = rangeFor(req);
      const previous = previousRange(range);
      const { page, limit, skip } = pagination(req);
      const cacheKey = `geo:cities:${cacheKeys(req, range, page, limit)}`;
      const cached = acquireCache<Record<string, unknown>>(cacheKey);
      if (cached) return res.status(200).json(cached);

      const match = baseMatch(req, range);
      const previousMatch = { ...baseMatch(req, previous), createdAt: dateFilter(previous).createdAt };
      const [result, previousRows] = await Promise.all([
        TrafficLog.aggregate<any>([
          { $match: match },
          {
            $facet: {
              rows: [
                {
                  $group: {
                    _id: {
                      country: countryKeyExpression,
                      city: { $ifNull: ["$city", "Unknown"] },
                      region: { $ifNull: ["$region", { $ifNull: ["$province", "Unknown"] }] },
                    },
                    country: { $first: { $ifNull: ["$country", "Unknown"] } },
                    visits: { $sum: 1 },
                    pageViews: { $sum: pageViewExpression },
                    unique: { $addToSet: visitorKeyExpression },
                  },
                },
                {
                  $project: {
                    country: 1,
                    visits: 1,
                    pageViews: 1,
                    uniqueVisitors: { $size: "$unique" },
                  },
                },
                { $sort: { visits: -1, "_id.country": 1, "_id.city": 1 } },
                { $skip: skip },
                { $limit: limit },
              ],
              totals: [
                {
                  $group: {
                    _id: null,
                    visits: { $sum: 1 },
                    pageViews: { $sum: pageViewExpression },
                    unique: { $addToSet: visitorKeyExpression },
                    cities: {
                      $addToSet: {
                        country: countryKeyExpression,
                        city: { $ifNull: ["$city", "Unknown"] },
                        region: { $ifNull: ["$region", "Unknown"] },
                      },
                    },
                  },
                },
                {
                  $project: {
                    visits: 1,
                    pageViews: 1,
                    uniqueVisitors: { $size: "$unique" },
                    cities: { $size: "$cities" },
                  },
                },
              ],
            },
          },
        ]),
        TrafficLog.aggregate<any>([
          { $match: previousMatch },
          {
            $group: {
              _id: {
                country: countryKeyExpression,
                city: { $ifNull: ["$city", "Unknown"] },
                region: { $ifNull: ["$region", { $ifNull: ["$province", "Unknown"] }] },
              },
              visits: { $sum: 1 },
            },
          },
        ]),
      ]);

      const totals = result[0]?.totals?.[0] ?? {};
      const previousByCity = previousMap(previousRows, (row) =>
        `${row._id?.country ?? "UNKNOWN"}\u0000${row._id?.city ?? "Unknown"}\u0000${row._id?.region ?? "Unknown"}`
      );
      const totalVisits = safeNumber(totals.visits);
      const rows = (result[0]?.rows ?? []).map((row: any) => {
        const code = String(row._id?.country ?? "UNKNOWN");
        const city = String(row._id?.city ?? "Unknown");
        const region = String(row._id?.region ?? "Unknown");
        const key = `${code}\u0000${city}\u0000${region}`;
        return {
          countryCode: /^[A-Z]{2}$/.test(code) ? code : code === "UNKNOWN" ? "UNKNOWN" : code,
          country: countryLabel(code, String(row.country ?? "")),
          city,
          region,
          visits: safeNumber(row.visits),
          pageViews: safeNumber(row.pageViews),
          uniqueVisitors: safeNumber(row.uniqueVisitors),
          percentage: percent(safeNumber(row.visits), totalVisits),
          changePercent: changePercent(
            safeNumber(row.visits),
            previousByCity.get(key) ?? 0
          ),
        };
      });
      const payload = {
        success: true,
        timezone: TIMEZONE,
        range,
        previousRange: previous,
        rows,
        totals: {
          visits: totalVisits,
          pageViews: safeNumber(totals.pageViews),
          uniqueVisitors: safeNumber(totals.uniqueVisitors),
          cities: safeNumber(totals.cities),
        },
        pagination: {
          page,
          limit,
          total: safeNumber(totals.cities),
          pages: Math.ceil(safeNumber(totals.cities) / limit),
        },
      };
      storeCache(cacheKey, payload);
      res.status(200).json(payload);
    } catch (error) {
      if (error instanceof ErrorHandler) return next(error);
      sendFailure(next, "Unable to load city analytics", error);
    }
  }
);

export const getTrafficAcquisition = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const range = rangeFor(req);
      const previous = previousRange(range);
      const cacheKey = `acquisition:${cacheKeys(req, range, 1, 100)}`;
      const cached = acquireCache<Record<string, unknown>>(cacheKey);
      if (cached) return res.status(200).json(cached);

      const match = baseMatch(req, range);
      const previousMatch = { ...baseMatch(req, previous), createdAt: dateFilter(previous).createdAt };
      const [result, previousSources] = await Promise.all([
        TrafficLog.aggregate<any>([
          { $match: match },
          {
            $facet: {
              totals: [
                {
                  $group: {
                    _id: null,
                    visits: { $sum: 1 },
                    pageViews: { $sum: pageViewExpression },
                    unique: { $addToSet: visitorKeyExpression },
                  },
                },
                {
                  $project: {
                    visits: 1,
                    pageViews: 1,
                    uniqueVisitors: { $size: "$unique" },
                  },
                },
              ],
              sources: [
                {
                  $group: {
                    _id: { $ifNull: ["$source", "unknown"] },
                    category: { $first: { $ifNull: ["$sourceCategory", "unknown"] } },
                    visits: { $sum: 1 },
                    unique: { $addToSet: visitorKeyExpression },
                  },
                },
                { $project: { category: 1, visits: 1, uniqueVisitors: { $size: "$unique" } } },
                { $sort: { visits: -1, _id: 1 } },
                { $limit: 50 },
              ],
              channels: [
                {
                  $group: {
                    _id: { $ifNull: ["$sourceCategory", "unknown"] },
                    visits: { $sum: 1 },
                    unique: { $addToSet: visitorKeyExpression },
                  },
                },
                { $project: { visits: 1, uniqueVisitors: { $size: "$unique" } } },
                { $sort: { visits: -1 } },
              ],
              referrers: [
                {
                  $match: {
                    eventType: "pageview",
                    referrerDomain: { $nin: ["", null] },
                  },
                },
                {
                  $group: {
                    _id: "$referrerDomain",
                    visits: { $sum: 1 },
                    unique: { $addToSet: visitorKeyExpression },
                  },
                },
                { $project: { visits: 1, uniqueVisitors: { $size: "$unique" } } },
                { $sort: { visits: -1, _id: 1 } },
                { $limit: 20 },
              ],
              landingPages: [
                {
                  $match: {
                    eventType: "pageview",
                    landingPage: { $nin: ["", null] },
                  },
                },
                {
                  $group: {
                    _id: "$landingPage",
                    visits: { $sum: 1 },
                    unique: { $addToSet: visitorKeyExpression },
                  },
                },
                { $project: { visits: 1, uniqueVisitors: { $size: "$unique" } } },
                { $sort: { visits: -1, _id: 1 } },
                { $limit: 20 },
              ],
              campaigns: [
                {
                  $match: {
                    eventType: "pageview",
                    utmCampaign: { $nin: ["", null] },
                  },
                },
                {
                  $group: {
                    _id: {
                      source: { $ifNull: ["$utmSource", "unknown"] },
                      medium: { $ifNull: ["$utmMedium", "unknown"] },
                      campaign: "$utmCampaign",
                      content: { $ifNull: ["$utmContent", ""] },
                      term: { $ifNull: ["$utmTerm", ""] },
                    },
                    visits: { $sum: 1 },
                    unique: { $addToSet: visitorKeyExpression },
                  },
                },
                { $project: { visits: 1, uniqueVisitors: { $size: "$unique" } } },
                { $sort: { visits: -1, "_id.campaign": 1 } },
                { $limit: 20 },
              ],
            },
          },
        ]),
        TrafficLog.aggregate<any>([
          { $match: previousMatch },
          {
            $group: {
              _id: { $ifNull: ["$source", "unknown"] },
              visits: { $sum: 1 },
            },
          },
        ]),
      ]);

      const totals = result[0]?.totals?.[0] ?? {};
      const totalVisits = safeNumber(totals.visits);
      const previousBySource = previousMap(previousSources, (row) => String(row._id ?? "unknown"));
      const sources = (result[0]?.sources ?? []).map((row: any) => ({
        source: String(row._id ?? "unknown"),
        category: String(row.category ?? "unknown"),
        visits: safeNumber(row.visits),
        uniqueVisitors: safeNumber(row.uniqueVisitors),
        percentage: percent(safeNumber(row.visits), totalVisits),
        changePercent: changePercent(
          safeNumber(row.visits),
          previousBySource.get(String(row._id ?? "unknown")) ?? 0
        ),
      }));
      const channels = (result[0]?.channels ?? []).map((row: any) => ({
        channel: String(row._id ?? "unknown"),
        visits: safeNumber(row.visits),
        uniqueVisitors: safeNumber(row.uniqueVisitors),
        percentage: percent(safeNumber(row.visits), totalVisits),
      }));
      const mapReferrer = (row: any) => ({
        value: String(row._id),
        visits: safeNumber(row.visits),
        uniqueVisitors: safeNumber(row.uniqueVisitors),
        percentage: percent(safeNumber(row.visits), totalVisits),
      });
      const campaigns = (result[0]?.campaigns ?? []).map((row: any) => ({
        source: String(row._id?.source ?? "unknown"),
        medium: String(row._id?.medium ?? "unknown"),
        campaign: String(row._id?.campaign ?? "unknown"),
        content: String(row._id?.content ?? ""),
        term: String(row._id?.term ?? ""),
        visits: safeNumber(row.visits),
        uniqueVisitors: safeNumber(row.uniqueVisitors),
        percentage: percent(safeNumber(row.visits), totalVisits),
      }));
      const payload = {
        success: true,
        timezone: TIMEZONE,
        range,
        previousRange: previous,
        totals: {
          visits: totalVisits,
          pageViews: safeNumber(totals.pageViews),
          uniqueVisitors: safeNumber(totals.uniqueVisitors),
          directVisits: result[0]?.channels?.find((row: any) => row._id === "direct")?.visits ?? 0,
          organicVisits: result[0]?.channels?.find((row: any) => row._id === "organic_search")?.visits ?? 0,
        },
        sources,
        channels,
        referrers: (result[0]?.referrers ?? []).map(mapReferrer),
        landingPages: (result[0]?.landingPages ?? []).map(mapReferrer),
        campaigns,
      };
      storeCache(cacheKey, payload);
      res.status(200).json(payload);
    } catch (error) {
      if (error instanceof ErrorHandler) return next(error);
      sendFailure(next, "Unable to load acquisition analytics", error);
    }
  }
);

export const getTrafficCampaigns = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const range = rangeFor(req);
      const { page, limit, skip } = pagination(req);
      const cacheKey = `campaigns:${cacheKeys(req, range, page, limit)}`;
      const cached = acquireCache<Record<string, unknown>>(cacheKey);
      if (cached) return res.status(200).json(cached);

      const match = baseMatch(req, range);
      const [result] = await Promise.all([
        TrafficLog.aggregate<any>([
          {
            $match: {
              ...match,
              eventType: "pageview",
              utmCampaign: { $nin: ["", null] },
            },
          },
          {
            $facet: {
              rows: [
                {
                  $group: {
                    _id: {
                      source: { $ifNull: ["$utmSource", "unknown"] },
                      medium: { $ifNull: ["$utmMedium", "unknown"] },
                      campaign: "$utmCampaign",
                      content: { $ifNull: ["$utmContent", ""] },
                      term: { $ifNull: ["$utmTerm", ""] },
                    },
                    visits: { $sum: 1 },
                    unique: { $addToSet: visitorKeyExpression },
                    lastSeen: { $max: "$createdAt" },
                  },
                },
                { $project: { visits: 1, uniqueVisitors: { $size: "$unique" }, lastSeen: 1 } },
                { $sort: { visits: -1, "_id.campaign": 1 } },
                { $skip: skip },
                { $limit: limit },
              ],
              total: [
                {
                  $group: {
                    _id: {
                      source: { $ifNull: ["$utmSource", "unknown"] },
                      medium: { $ifNull: ["$utmMedium", "unknown"] },
                      campaign: "$utmCampaign",
                      content: { $ifNull: ["$utmContent", ""] },
                      term: { $ifNull: ["$utmTerm", ""] },
                    },
                  },
                },
                { $count: "count" },
              ],
            },
          },
        ]),
      ]);
      const totals = result[0]?.total?.[0]?.count ?? 0;
      const rows = (result[0]?.rows ?? []).map((row: any) => ({
        source: String(row._id?.source ?? "unknown"),
        medium: String(row._id?.medium ?? "unknown"),
        campaign: String(row._id?.campaign ?? "unknown"),
        content: String(row._id?.content ?? ""),
        term: String(row._id?.term ?? ""),
        visits: safeNumber(row.visits),
        uniqueVisitors: safeNumber(row.uniqueVisitors),
        lastSeen: row.lastSeen,
      }));
      const payload = {
        success: true,
        timezone: TIMEZONE,
        range,
        rows,
        pagination: { page, limit, total: safeNumber(totals), pages: Math.ceil(safeNumber(totals) / limit) },
      };
      storeCache(cacheKey, payload);
      res.status(200).json(payload);
    } catch (error) {
      if (error instanceof ErrorHandler) return next(error);
      sendFailure(next, "Unable to load campaign analytics", error);
    }
  }
);
