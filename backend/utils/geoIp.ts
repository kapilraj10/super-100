import fs from "fs";
import path from "path";
import ipaddr from "ipaddr.js";
import maxmind, { CityResponse, Reader } from "maxmind";

const TRUTHY = new Set(["1", "true", "yes", "on"]);
const isTruthy = (value: string | undefined): boolean =>
  TRUTHY.has((value || "").trim().toLowerCase());

const isPrivateOrSpecial = (ip: string): boolean => {
  if (!ipaddr.isValid(ip)) return true;
  const parsed = ipaddr.process(ip);
  const range = parsed.range();
  return (
    range === "loopback" ||
    range === "private" ||
    range === "linkLocal" ||
    range === "uniqueLocal" ||
    range === "unspecified" ||
    range === "multicast" ||
    range === "reserved" ||
    range === "broadcast" ||
    range === "carrierGradeNat"
  );
};

export type GeoLookupResult = {
  country: string;
  countryCode: string;
  region: string;
  city: string;
  geoProvider: "maxmind" | "cloudflare" | "none";
  geoLookupStatus: "resolved" | "not_found" | "unavailable" | "private";
};

const UNKNOWN_GEO: GeoLookupResult = {
  country: "Unknown",
  countryCode: "UNKNOWN",
  region: "Unknown",
  city: "Unknown",
  geoProvider: "none",
  geoLookupStatus: "unavailable",
};

const PRIVATE_GEO: GeoLookupResult = {
  ...UNKNOWN_GEO,
  geoLookupStatus: "private",
};

const cleanLabel = (value: unknown): string => {
  if (typeof value !== "string") return "Unknown";
  const normalized = value.trim().replace(/\s+/g, " ").slice(0, 80);
  return normalized || "Unknown";
};

const cleanCountryCode = (value: unknown): string => {
  if (typeof value !== "string") return "UNKNOWN";
  const normalized = value.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(normalized) && normalized !== "XX"
    ? normalized
    : "UNKNOWN";
};

const readPositiveInt = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value <= 0) {
    console.warn(`${name} must be a positive integer; using ${fallback}`);
    return fallback;
  }
  return value;
};

const cacheTtlMs = readPositiveInt("GEOIP_CACHE_TTL_MS", 10 * 60 * 1000);
const cacheMaxEntries = readPositiveInt("GEOIP_CACHE_MAX_ENTRIES", 5000);
const cache = new Map<string, { expiresAt: number; value: GeoLookupResult }>();

let reader: Reader<CityResponse> | null = null;
let readerPath: string | null = null;
let readerErrorLogged = false;
let openPromise: Promise<Reader<CityResponse> | null> | null = null;

const configuredDbPath = (): string | null => {
  const raw = process.env.GEOIP_DB_PATH?.trim();
  if (!raw) return null;
  return path.isAbsolute(raw) ? raw : path.resolve(process.cwd(), raw);
};

export const resetGeoIpForTests = (): void => {
  cache.clear();
  reader = null;
  readerPath = null;
  readerErrorLogged = false;
  openPromise = null;
};

const pruneCache = (now: number): void => {
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(key);
  }
  while (cache.size > cacheMaxEntries) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    cache.delete(oldest);
  }
};

const cacheGet = (ip: string): GeoLookupResult | null => {
  const now = Date.now();
  const existing = cache.get(ip);
  if (!existing) return null;
  if (existing.expiresAt <= now) {
    cache.delete(ip);
    return null;
  }
  cache.delete(ip);
  cache.set(ip, existing);
  return existing.value;
};

const cacheSet = (ip: string, value: GeoLookupResult): void => {
  const now = Date.now();
  pruneCache(now);
  cache.set(ip, { expiresAt: now + Math.max(cacheTtlMs, 1000), value });
};

const getReader = async (): Promise<Reader<CityResponse> | null> => {
  const dbPath = configuredDbPath();
  if (!dbPath) return null;
  if (reader && readerPath === dbPath) return reader;
  if (openPromise && readerPath === dbPath) return openPromise;

  readerPath = dbPath;
  openPromise = (async () => {
    try {
      if (!fs.existsSync(dbPath)) {
        if (!readerErrorLogged) {
          console.warn("GeoIP database file not found; geo analytics will use Unknown until configured");
          readerErrorLogged = true;
        }
        return null;
      }
      reader = await maxmind.open<CityResponse>(dbPath, {
        cache: { max: 1000 },
        watchForUpdates: process.env.NODE_ENV !== "test",
        watchForUpdatesNonPersistent: true,
      });
      readerErrorLogged = false;
      return reader;
    } catch (error) {
      if (!readerErrorLogged) {
        const errorName = error instanceof Error ? error.name : "UnknownError";
        console.error(`GeoIP database could not be loaded (${errorName})`);
        readerErrorLogged = true;
      }
      reader = null;
      return null;
    }
  })();

  const result = await openPromise;
  openPromise = null;
  return result;
};

const fromCityResponse = (response: CityResponse | null): GeoLookupResult => {
  if (!response) {
    return { ...UNKNOWN_GEO, geoProvider: "maxmind", geoLookupStatus: "not_found" };
  }
  const countryCode = cleanCountryCode(response.country?.iso_code);
  const country = cleanLabel(response.country?.names?.en);
  const region = cleanLabel(response.subdivisions?.[0]?.names?.en);
  const city = cleanLabel(response.city?.names?.en);
  return {
    country: countryCode === "UNKNOWN" && country === "Unknown" ? "Unknown" : country,
    countryCode,
    region,
    city,
    geoProvider: "maxmind",
    geoLookupStatus:
      countryCode === "UNKNOWN" && country === "Unknown" && region === "Unknown" && city === "Unknown"
        ? "not_found"
        : "resolved",
  };
};

export type TrustedCloudflareGeo = {
  countryCode?: string;
  country?: string;
  region?: string;
  city?: string;
};

export const normalizeCloudflareCountry = (value: string | undefined): string => {
  const country = cleanCountryCode(value);
  return country === "UNKNOWN" ? "Unknown" : country;
};

export const lookupGeo = async (
  ip: string | undefined,
  trustedCloudflare?: TrustedCloudflareGeo
): Promise<GeoLookupResult> => {
  const trustedCountryCode = cleanCountryCode(trustedCloudflare?.countryCode);
  const trustedCountry = cleanLabel(trustedCloudflare?.country);
  const trustedRegion = cleanLabel(trustedCloudflare?.region);
  const trustedCity = cleanLabel(trustedCloudflare?.city);
  const hasTrustedCloudflare =
    trustedCountryCode !== "UNKNOWN" ||
    trustedCountry !== "Unknown" ||
    trustedRegion !== "Unknown" ||
    trustedCity !== "Unknown";

  const normalizedIp = ip && ipaddr.isValid(ip) ? ipaddr.process(ip).toString() : "";
  if (!normalizedIp || normalizedIp === "unknown") {
    if (hasTrustedCloudflare) {
      return {
        country: trustedCountry !== "Unknown" ? trustedCountry : trustedCountryCode === "UNKNOWN" ? "Unknown" : trustedCountryCode,
        countryCode: trustedCountryCode,
        region: trustedRegion,
        city: trustedCity,
        geoProvider: "cloudflare",
        geoLookupStatus: "resolved",
      };
    }
    return { ...UNKNOWN_GEO, geoLookupStatus: "unavailable" };
  }
  if (isPrivateOrSpecial(normalizedIp)) {
    cacheSet(normalizedIp, PRIVATE_GEO);
    return PRIVATE_GEO;
  }

  const cached = cacheGet(normalizedIp);
  if (cached) {
    if (cached.geoLookupStatus === "resolved") return cached;
    if (hasTrustedCloudflare) {
      return {
        country: trustedCountry !== "Unknown" ? trustedCountry : trustedCountryCode,
        countryCode: trustedCountryCode,
        region: trustedRegion,
        city: trustedCity,
        geoProvider: "cloudflare",
        geoLookupStatus: "resolved",
      };
    }
    return cached;
  }

  const dbReader = await getReader();
  if (dbReader) {
    try {
      const resolved = fromCityResponse(dbReader.get(normalizedIp));
      const merged =
        resolved.geoLookupStatus === "resolved"
          ? {
              ...resolved,
              region:
                resolved.region === "Unknown" && trustedRegion !== "Unknown"
                  ? trustedRegion
                  : resolved.region,
              city:
                resolved.city === "Unknown" && trustedCity !== "Unknown"
                  ? trustedCity
                  : resolved.city,
            }
          : hasTrustedCloudflare
            ? {
                country: trustedCountry !== "Unknown" ? trustedCountry : trustedCountryCode,
                countryCode: trustedCountryCode,
                region: trustedRegion,
                city: trustedCity,
                geoProvider: "cloudflare" as const,
                geoLookupStatus: "resolved" as const,
              }
            : resolved;
      cacheSet(normalizedIp, merged);
      return merged;
    } catch (error) {
      if (!readerErrorLogged) {
        const errorName = error instanceof Error ? error.name : "UnknownError";
        console.error(`GeoIP lookup failed (${errorName})`);
        readerErrorLogged = true;
      }
    }
  }

  if (hasTrustedCloudflare) {
    const value: GeoLookupResult = {
      country: trustedCountry !== "Unknown" ? trustedCountry : trustedCountryCode,
      countryCode: trustedCountryCode,
      region: trustedRegion,
      city: trustedCity,
      geoProvider: "cloudflare",
      geoLookupStatus: "resolved",
    };
    cacheSet(normalizedIp, value);
    return value;
  }

  const unavailable = { ...UNKNOWN_GEO, geoLookupStatus: "unavailable" as const };
  cacheSet(normalizedIp, unavailable);
  return unavailable;
};

export type TrafficSourceCategory =
  | "direct"
  | "internal"
  | "organic_search"
  | "social"
  | "email"
  | "paid"
  | "campaign"
  | "referral"
  | "unknown";

export type TrafficSourceResult = {
  source: string;
  medium: string;
  campaign: string;
  referrerDomain: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmTerm: string;
  utmContent: string;
  landingPage: string;
  sourceCategory: TrafficSourceCategory;
};

const SEARCH_DOMAINS = [
  "google.",
  "bing.com",
  "duckduckgo.com",
  "yahoo.",
  "baidu.com",
  "yandex.",
  "ecosia.org",
  "ask.com",
];
const SOCIAL_DOMAINS = [
  "facebook.com",
  "m.facebook.com",
  "l.facebook.com",
  "instagram.com",
  "t.co",
  "twitter.com",
  "x.com",
  "linkedin.com",
  "youtube.com",
  "youtu.be",
  "tiktok.com",
  "pinterest.com",
  "reddit.com",
  "threads.net",
  "whatsapp.com",
];
const EMAIL_DOMAINS = [
  "mail.google.com",
  "outlook.live.com",
  "mail.yahoo.com",
];

const cleanToken = (value: unknown, max = 120): string => {
  if (typeof value !== "string") return "";
  return value.trim().slice(0, max);
};

const normalizeHost = (host: string): string =>
  host.trim().toLowerCase().replace(/^\.+|\.+$/g, "").replace(/^www\./, "");

const domainMatches = (host: string, patterns: string[]): boolean =>
  patterns.some((pattern) =>
    pattern.endsWith(".")
      ? host === pattern.slice(0, -1) || host.endsWith(`.${pattern.slice(0, -1)}`) || host.startsWith(pattern)
      : host === pattern || host.endsWith(`.${pattern}`)
  );

export const getReferrerDomain = (referrer: string | undefined): string => {
  if (!referrer) return "";
  try {
    const url = new URL(referrer);
    if (!["http:", "https:"].includes(url.protocol)) return "";
    return normalizeHost(url.hostname).slice(0, 120);
  } catch {
    return "";
  }
};

const SAFE_PATH_SEGMENT = /^[a-zA-Z0-9._~!$&'()*+,;=:@%-]{1,64}$/;

const safePathname = (pathname: string | undefined): string => {
  const raw = (pathname || "/").split("?")[0].slice(0, 180);
  const segments = raw.split("/");
  const safe = segments.map((segment) => {
    if (
      /^[a-f\d]{24}$/i.test(segment) ||
      /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(segment) ||
      /^\d{6,}$/.test(segment)
    ) {
      return ":id";
    }
    if (!segment) return "";
    return SAFE_PATH_SEGMENT.test(segment) ? segment.slice(0, 64) : "unknown";
  });
  return `/${safe.filter(Boolean).join("/")}`.replace(/\/{2,}/g, "/").slice(0, 180) || "/";
};

const parsePageUrl = (value: string | undefined): URL | null => {
  if (!value) return null;
  try {
    if (value.startsWith("//")) return null;
    const url = new URL(value, "https://super100.local");
    if (!["http:", "https:"].includes(url.protocol)) return null;
    return url;
  } catch {
    return null;
  }
};

const sanitizeLandingPage = (value: string | undefined): string => {
  const url = parsePageUrl(value);
  return safePathname(url?.pathname || (value?.startsWith("/") ? value : "/"));
};

const SOURCE_ALIASES = new Map<string, string>([
  ["google", "google"],
  ["googleads", "google"],
  ["adwords", "google"],
  ["google-adwords", "google"],
  ["google_search", "google"],
  ["bing", "bing"],
  ["microsoft", "bing"],
  ["msn", "bing"],
  ["facebook", "facebook"],
  ["fb", "facebook"],
  ["meta", "facebook"],
  ["instagram", "instagram"],
  ["ig", "instagram"],
  ["tiktok", "tiktok"],
  ["tik-tok", "tiktok"],
  ["youtube", "youtube"],
  ["yt", "youtube"],
  ["linkedin", "linkedin"],
  ["twitter", "twitter"],
  ["x", "twitter"],
  ["email", "email"],
  ["newsletter", "email"],
  ["direct", "direct"],
  ["internal", "internal"],
  ["referral", "referral"],
]);

const platformForDomain = (domain: string): string | null => {
  if (!domain) return null;
  if (domainMatches(domain, ["google."])) return "google";
  if (domainMatches(domain, ["bing.com"])) return "bing";
  if (domainMatches(domain, ["duckduckgo.com"])) return "duckduckgo";
  if (domainMatches(domain, ["yahoo."])) return "yahoo";
  if (domainMatches(domain, ["baidu.com"])) return "baidu";
  if (domainMatches(domain, ["yandex."])) return "yandex";
  if (domainMatches(domain, ["ecosia.org"])) return "ecosia";
  if (domainMatches(domain, ["facebook.com"])) return "facebook";
  if (domainMatches(domain, ["instagram.com"])) return "instagram";
  if (domainMatches(domain, ["tiktok.com"])) return "tiktok";
  if (domainMatches(domain, ["youtube.com", "youtu.be"])) return "youtube";
  if (domainMatches(domain, ["linkedin.com"])) return "linkedin";
  if (domainMatches(domain, ["twitter.com", "x.com", "t.co"])) return "twitter";
  if (domainMatches(domain, ["pinterest.com"])) return "pinterest";
  if (domainMatches(domain, ["reddit.com"])) return "reddit";
  if (domainMatches(domain, ["threads.net"])) return "threads";
  if (domainMatches(domain, ["whatsapp.com"])) return "whatsapp";
  if (domainMatches(domain, EMAIL_DOMAINS)) return "email";
  return null;
};

const canonicalSource = (value: string | undefined): string | null => {
  const normalized = cleanToken(value, 120).toLowerCase().replace(/\s+/g, "-");
  if (!normalized) return null;
  return SOURCE_ALIASES.get(normalized) ?? platformForDomain(normalized) ?? null;
};

const isInternalHost = (host: string, internalHosts: Set<string>): boolean => {
  const normalized = normalizeHost(host);
  if (!normalized) return false;
  if (internalHosts.has(normalized)) return true;
  for (const internal of internalHosts) {
    if (normalized === internal || normalized.endsWith(`.${internal}`)) return true;
  }
  return false;
};

export const classifyTrafficSource = ({
  landingPage,
  referrer,
  internalHosts,
}: {
  landingPage: string | undefined;
  referrer: string | undefined;
  internalHosts: Set<string>;
}): TrafficSourceResult => {
  const targetUrl = parsePageUrl(landingPage);
  const fallbackUrl = parsePageUrl(referrer);
  const utmSource = cleanToken(targetUrl?.searchParams.get("utm_source") || fallbackUrl?.searchParams.get("utm_source"));
  const utmMedium = cleanToken(targetUrl?.searchParams.get("utm_medium") || fallbackUrl?.searchParams.get("utm_medium"));
  const utmCampaign = cleanToken(targetUrl?.searchParams.get("utm_campaign") || fallbackUrl?.searchParams.get("utm_campaign"));
  const utmTerm = cleanToken(targetUrl?.searchParams.get("utm_term") || fallbackUrl?.searchParams.get("utm_term"));
  const utmContent = cleanToken(targetUrl?.searchParams.get("utm_content") || fallbackUrl?.searchParams.get("utm_content"));
  const landing = sanitizeLandingPage(landingPage || referrer);
  const referrerDomain = getReferrerDomain(referrer);
  const hasClickId = ["gclid", "fbclid", "msclkid", "ttclid"].some((key) =>
    Boolean(targetUrl?.searchParams.get(key) || fallbackUrl?.searchParams.get(key))
  );

  let source = "direct";
  let medium = "none";
  let sourceCategory: TrafficSourceCategory = "direct";

  if (utmSource || utmMedium || utmCampaign) {
    source = canonicalSource(utmSource) || "campaign";
    medium = utmMedium || (hasClickId ? "cpc" : "campaign");
    const mediumLower = medium.toLowerCase();
    if (
      hasClickId ||
      /(cpc|ppc|paid|ads|ad|display|affiliate|paid-social|paid_social)/.test(mediumLower)
    ) {
      sourceCategory = "paid";
    } else if (/(email|e-mail|newsletter)/.test(mediumLower) || source === "email") {
      sourceCategory = "email";
      medium = mediumLower || "email";
    } else if (/(social|social-media|social_media)/.test(mediumLower)) {
      sourceCategory = "social";
    } else if (/(organic|search)/.test(mediumLower)) {
      sourceCategory = "organic_search";
    } else if (referrerDomain && isInternalHost(referrerDomain, internalHosts)) {
      sourceCategory = "internal";
      source = "internal";
    } else {
      sourceCategory = "campaign";
    }
  } else if (referrerDomain) {
    if (isInternalHost(referrerDomain, internalHosts)) {
      source = "internal";
      medium = "internal";
      sourceCategory = "internal";
    } else if (domainMatches(referrerDomain, SEARCH_DOMAINS)) {
      source = platformForDomain(referrerDomain) || "organic_search";
      medium = "organic";
      sourceCategory = "organic_search";
    } else if (domainMatches(referrerDomain, SOCIAL_DOMAINS)) {
      source = platformForDomain(referrerDomain) || "social";
      medium = "social";
      sourceCategory = "social";
    } else if (domainMatches(referrerDomain, EMAIL_DOMAINS)) {
      source = "email";
      medium = "email";
      sourceCategory = "email";
    } else {
      source = "referral";
      medium = "referral";
      sourceCategory = "referral";
    }
  } else if (hasClickId) {
    source = "campaign";
    medium = "cpc";
    sourceCategory = "paid";
  }

  return {
    source: cleanToken(source, 120) || "direct",
    medium: cleanToken(medium, 120) || "none",
    campaign: utmCampaign,
    referrerDomain,
    utmSource,
    utmMedium,
    utmCampaign,
    utmTerm,
    utmContent,
    landingPage: landing,
    sourceCategory,
  };
};

export const parseDeviceType = (userAgent: string | undefined): "mobile" | "desktop" | "tablet" | "bot" | "unknown" => {
  const ua = (userAgent || "").toLowerCase();
  if (!ua) return "unknown";
  if (/(bot|spider|crawl|slurp|bingpreview|facebookexternalhit|monitoring|headless)/.test(ua)) return "bot";
  if (/(ipad|tablet|kindle|silk|playbook)/.test(ua)) return "tablet";
  if (/(mobi|android|iphone|ipod|phone)/.test(ua)) return "mobile";
  if (/(windows|macintosh|linux|x11|cros)/.test(ua)) return "desktop";
  return "unknown";
};

export const shouldEnableGeoLookup = (): boolean =>
  process.env.GEOIP_ENABLED === undefined ? true : isTruthy(process.env.GEOIP_ENABLED);
