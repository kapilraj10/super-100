type CacheEntry = { expiresAt: number; value: unknown };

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

const ttlMs = readPositiveInt("TRAFFIC_ANALYTICS_CACHE_TTL_MS", 15_000);
const maxEntries = readPositiveInt("TRAFFIC_ANALYTICS_CACHE_MAX_ENTRIES", 300);
const cache = new Map<string, CacheEntry>();

const prune = (now: number): void => {
  for (const [key, entry] of cache) {
    if (entry.expiresAt <= now) cache.delete(key);
  }
  while (cache.size > maxEntries) {
    const oldest = cache.keys().next().value;
    if (!oldest) break;
    cache.delete(oldest);
  }
};

export const getAnalyticsCache = <T>(key: string): T | null => {
  const now = Date.now();
  const existing = cache.get(key);
  if (!existing) return null;
  if (existing.expiresAt <= now) {
    cache.delete(key);
    return null;
  }
  cache.delete(key);
  cache.set(key, existing);
  return existing.value as T;
};

export const setAnalyticsCache = (key: string, value: unknown): void => {
  const now = Date.now();
  prune(now);
  cache.set(key, { expiresAt: now + ttlMs, value });
};

export const resetAnalyticsCacheForTests = (): void => {
  cache.clear();
};
