import { createHmac } from "crypto";
import ipaddr from "ipaddr.js";
import { redis } from "./redis";
import {
  CLOUDFLARE_IPV4_CIDRS,
  CLOUDFLARE_IPV6_CIDRS,
} from "./proxySecurity";
import IPBlock from "../models/ipBlock.model";

type IPAddress = ipaddr.IPv4 | ipaddr.IPv6;

export interface ParsedIPNetwork {
  cidr: string;
  ipVersion: "IPv4" | "IPv6";
  prefix: number;
  network: IPAddress;
}

const hashSecret = process.env.RATE_LIMIT_HASH_SECRET || process.env.ACCESS_TOKEN;
if (!hashSecret) {
  throw new Error("ACCESS_TOKEN must be configured for IP block key hashing");
}

const minimumPrefix = { IPv4: 16, IPv6: 48 } as const;
const protectedCidrs = [
  "0.0.0.0/8",
  "10.0.0.0/8",
  "100.64.0.0/10",
  "127.0.0.0/8",
  "169.254.0.0/16",
  "172.16.0.0/12",
  "192.0.0.0/24",
  "192.0.2.0/24",
  "192.168.0.0/16",
  "198.18.0.0/15",
  "198.51.100.0/24",
  "203.0.113.0/24",
  "224.0.0.0/4",
  "240.0.0.0/4",
  "::/128",
  "::1/128",
  "fc00::/7",
  "fe80::/10",
  "ff00::/8",
  "2001:db8::/32",
  ...CLOUDFLARE_IPV4_CIDRS,
  ...CLOUDFLARE_IPV6_CIDRS,
  ...(process.env.TRUSTED_PROXY_CIDRS || "")
    .split(",")
    .map((cidr) => cidr.trim())
    .filter(Boolean),
];

const parseNetwork = (cidr: string): [IPAddress, number] => {
  const parsed = ipaddr.parseCIDR(cidr);
  return [parsed[0], parsed[1]];
};

const networksOverlap = (
  first: IPAddress,
  firstPrefix: number,
  second: IPAddress,
  secondPrefix: number
): boolean => {
  if (first instanceof ipaddr.IPv4 && second instanceof ipaddr.IPv4) {
    return first.match(second, Math.min(firstPrefix, secondPrefix));
  }
  if (first instanceof ipaddr.IPv6 && second instanceof ipaddr.IPv6) {
    return first.match(second, Math.min(firstPrefix, secondPrefix));
  }
  return false;
};

const protectedNetworks = protectedCidrs.map(parseNetwork);
let activeBlockIndexReady = false;
let activeBlockSync: Promise<void> | null = null;

const readBoundedInt = (name: string, fallback: number, min: number, max: number): number => {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < min || value > max) {
    console.warn(`${name} must be an integer between ${min} and ${max}; using ${fallback}`);
    return fallback;
  }
  return value;
};

// Short-lived per-IP lookup cache. It removes the two Redis round-trips from
// most requests; entries expire quickly and every block change publishes an
// invalidation so other workers drop stale data immediately. When Redis is not
// ready the cache is bypassed, so a Redis outage still fails closed (503).
const IP_BLOCK_CACHE_TTL_MS = readBoundedInt(
  "IP_BLOCK_CACHE_TTL_MS",
  3_000,
  0,
  60_000
);
const IP_BLOCK_CACHE_MAX_ENTRIES = readBoundedInt(
  "IP_BLOCK_CACHE_MAX_ENTRIES",
  10_000,
  0,
  1_000_000
);
const IP_BLOCK_INVALIDATION_CHANNEL = "super100:ip-block:v1:invalidate";
const cacheEnabled =
  process.env.NODE_ENV !== "test" &&
  IP_BLOCK_CACHE_TTL_MS > 0 &&
  IP_BLOCK_CACHE_MAX_ENTRIES > 0;

type CachedLookup = { value: string | null; expiresAt: number };
const lookupCache = new Map<string, CachedLookup>();
let cacheSubscriber: ReturnType<typeof redis.duplicate> | null = null;

const clearLookupCache = (): void => {
  lookupCache.clear();
};

const redisIsReady = (): boolean => {
  const status = (redis as unknown as { status?: string }).status;
  // ioredis reports "ready" when commands can be served. The mock/undefined
  // case is only relevant to tests, where caching is disabled.
  return status === undefined || status === "ready";
};

const invalidateLookupCache = (): void => {
  clearLookupCache();
  const publisher = (redis as unknown as { publish?: (channel: string, message: string) => Promise<number> })
    .publish;
  if (typeof publisher === "function") {
    void redis
      .publish(IP_BLOCK_INVALIDATION_CHANNEL, "1")
      .catch((error: unknown) => {
        const name = error instanceof Error ? error.name : "UnknownError";
        console.error(`IP block cache invalidation publish failed (${name})`);
      });
  }
};

const ensureCacheSubscriber = (): void => {
  if (!cacheEnabled || cacheSubscriber) return;
  const duplicate = (redis as unknown as { duplicate?: () => ReturnType<typeof redis.duplicate> })
    .duplicate;
  if (typeof duplicate !== "function") return;
  try {
    cacheSubscriber = redis.duplicate();
    cacheSubscriber.on("message", (channel: string) => {
      if (channel === IP_BLOCK_INVALIDATION_CHANNEL) clearLookupCache();
    });
    cacheSubscriber.on("error", (error: unknown) => {
      const name = error instanceof Error ? error.name : "UnknownError";
      console.error(`IP block cache subscriber error (${name})`);
    });
    void cacheSubscriber
      .subscribe(IP_BLOCK_INVALIDATION_CHANNEL)
      .catch((error: unknown) => {
        const name = error instanceof Error ? error.name : "UnknownError";
        console.error(`IP block cache subscribe failed (${name})`);
      });
  } catch (error) {
    const name = error instanceof Error ? error.name : "UnknownError";
    console.error(`IP block cache subscriber setup failed (${name})`);
  }
};

const readCachedLookup = (ip: string): CachedLookup | undefined => {
  if (!cacheEnabled || !redisIsReady()) return undefined;
  const cached = lookupCache.get(ip);
  if (!cached) return undefined;
  if (cached.expiresAt <= Date.now()) {
    lookupCache.delete(ip);
    return undefined;
  }
  return cached;
};

const writeCachedLookup = (ip: string, value: string | null): void => {
  if (!cacheEnabled || !redisIsReady()) return;
  if (lookupCache.size >= IP_BLOCK_CACHE_MAX_ENTRIES) {
    const oldest = lookupCache.keys().next().value;
    if (oldest !== undefined) lookupCache.delete(oldest);
  }
  lookupCache.set(ip, { value, expiresAt: Date.now() + IP_BLOCK_CACHE_TTL_MS });
};

const resetActiveBlockIndex = (): void => {
  activeBlockIndexReady = false;
  activeBlockSync = null;
  clearLookupCache();
};

// A dropped/restarted Redis loses the block index. Re-hydrate from MongoDB on
// the next request instead of trusting the stale "ready" flag.
redis.on("close", resetActiveBlockIndex);
redis.on("end", () => {
  resetActiveBlockIndex();
  cacheSubscriber = null;
});

export const ensureActiveIPBlocksLoaded = async (): Promise<void> => {
  if (activeBlockIndexReady) return;
  // Do not hammer MongoDB with rehydration attempts while Redis is down; the
  // request is denied immediately instead.
  if (!redisIsReady()) throw new Error("Redis unavailable for IP block index");
  if (!activeBlockSync) {
    activeBlockSync = (async () => {
      const now = new Date();
      const expiredBlocks = await IPBlock.find({
        active: true,
        expiresAt: { $lte: now },
      });
      for (const block of expiredBlocks) {
        await removeBlockFromRedis(parseBlockNetwork(block.cidr));
        block.active = false;
        await block.save();
      }

      const activeBlocks = await IPBlock.find({
        active: true,
        $or: [{ expiresAt: { $exists: false } }, { expiresAt: { $gt: now } }],
      });
      for (const block of activeBlocks) {
        const network = parseBlockNetwork(block.cidr);
        const ttlSeconds = block.expiresAt
          ? Math.max(1, Math.ceil((block.expiresAt.getTime() - Date.now()) / 1000))
          : undefined;
        await addBlockToRedis(String(block._id), network, ttlSeconds, false);
      }
      invalidateLookupCache();
      activeBlockIndexReady = true;
    })().catch((error: unknown) => {
      activeBlockSync = null;
      throw error;
    });
  }
  await activeBlockSync;
};

export const parseBlockNetwork = (input: unknown): ParsedIPNetwork => {
  if (typeof input !== "string" || !input.trim()) {
    throw new Error("Enter an IP address or CIDR range");
  }

  const value = input.trim();
  let network: IPAddress;
  let prefix: number;
  if (value.includes("/")) {
    [network, prefix] = parseNetwork(value);
  } else {
    network = ipaddr.parse(value);
    prefix = network.kind() === "ipv4" ? 32 : 128;
  }

  if (network instanceof ipaddr.IPv6 && network.isIPv4MappedAddress()) {
    throw new Error("IPv4-mapped IPv6 addresses are not supported");
  }

  const ipVersion = network.kind() === "ipv4" ? "IPv4" : "IPv6";
  const maximumPrefix = ipVersion === "IPv4" ? 32 : 128;
  if (prefix < minimumPrefix[ipVersion] || prefix > maximumPrefix) {
    throw new Error(
      `${ipVersion} blocks must be ${minimumPrefix[ipVersion]} or narrower`
    );
  }

  const canonicalNetwork = addressAtPrefix(network, prefix);
  const canonicalCidr = `${canonicalNetwork.toString()}/${prefix}`;
  if (
    canonicalNetwork.range() !== "unicast" ||
    protectedNetworks.some(([protectedNetwork, protectedPrefix]) =>
      networksOverlap(
        canonicalNetwork,
        prefix,
        protectedNetwork,
        protectedPrefix
      )
    )
  ) {
    throw new Error("This range includes protected or non-public infrastructure");
  }

  return { cidr: canonicalCidr, ipVersion, prefix, network: canonicalNetwork };
};

export const assertBlockDoesNotIncludeAdmin = (
  network: ParsedIPNetwork,
  clientIp: string
): void => {
  if (!ipaddr.isValid(clientIp)) {
    throw new Error("Could not verify your current IP; blocking was not performed");
  }
  const address = ipaddr.process(clientIp);
  const maximumPrefix = address instanceof ipaddr.IPv4 ? 32 : 128;
  if (networksOverlap(address, maximumPrefix, network.network, network.prefix)) {
    throw new Error("You cannot block your current management IP or its range");
  }
};

const addressAtPrefix = (address: IPAddress, prefix: number): IPAddress => {
  const bytes = address.toByteArray();
  const masked = bytes.map((byte, index) => {
    const remaining = prefix - index * 8;
    if (remaining >= 8) return byte;
    if (remaining <= 0) return 0;
    const mask = (0xff << (8 - remaining)) & 0xff;
    return byte & mask;
  });
  return ipaddr.fromByteArray(masked);
};

const prefixSetKey = (ipVersion: "IPv4" | "IPv6") =>
  `super100:ip-block:v1:prefixes:${ipVersion === "IPv4" ? "4" : "6"}`;

const blockIndexKey = (
  ipVersion: "IPv4" | "IPv6",
  prefix: number,
  network: IPAddress
) => {
  const networkHash = createHmac("sha256", hashSecret)
    .update(network.toString())
    .digest("hex");
  return `super100:ip-block:v1:${ipVersion === "IPv4" ? "4" : "6"}:${prefix}:${networkHash}`;
};

export const addBlockToRedis = async (
  blockId: string,
  network: ParsedIPNetwork,
  ttlSeconds?: number,
  publishInvalidation = true
): Promise<void> => {
  ensureCacheSubscriber();
  const transaction = redis.multi();
  const key = blockIndexKey(network.ipVersion, network.prefix, network.network);
  if (ttlSeconds) transaction.set(key, blockId, "EX", ttlSeconds);
  else transaction.set(key, blockId);
  transaction.sadd(prefixSetKey(network.ipVersion), String(network.prefix));
  const results = await transaction.exec();
  if (!results) throw new Error("Redis did not execute the block update");
  const failure = results.find(([error]) => error);
  if (failure?.[0]) throw failure[0];
  if (publishInvalidation) invalidateLookupCache();
};

export const removeBlockFromRedis = async (
  network: ParsedIPNetwork
): Promise<void> => {
  await redis.del(
    blockIndexKey(network.ipVersion, network.prefix, network.network)
  );
  invalidateLookupCache();
};

export const findMatchingIPBlock = async (ip: string): Promise<string | null> => {
  if (!ipaddr.isValid(ip)) return null;
  ensureCacheSubscriber();
  const normalizedIp = ipaddr.process(ip).toString();
  const cached = readCachedLookup(normalizedIp);
  if (cached) return cached.value;

  const address = ipaddr.process(ip);
  const ipVersion = address.kind() === "ipv4" ? "IPv4" : "IPv6";
  const prefixSet = await redis.smembers(prefixSetKey(ipVersion));
  const maximumPrefix = address.kind() === "ipv4" ? 32 : 128;
  const prefixes = new Set(
    prefixSet
      .map(Number)
      .filter(
        (prefix) =>
          Number.isInteger(prefix) &&
          prefix >= minimumPrefix[ipVersion] &&
          prefix <= maximumPrefix
      )
  );
  prefixes.add(maximumPrefix);

  const orderedPrefixes = [...prefixes].sort((a, b) => b - a);
  const keys = orderedPrefixes.map((prefix) =>
    blockIndexKey(
      ipVersion,
      prefix,
      addressAtPrefix(address, prefix)
    )
  );
  const matches = await redis.mget(...keys);
  const matchIndex = matches.findIndex(Boolean);
  const result = matchIndex === -1 ? null : matches[matchIndex] ?? null;
  writeCachedLookup(normalizedIp, result);
  return result;
};
