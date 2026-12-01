import mongoose from "mongoose";
import { createHash } from "crypto";
import { MongoMemoryServer } from "mongodb-memory-server";

export const redisStore = new Map<string, string>();
const rateLimitExpirations = new Map<string, number>();
export const fakeRedis = {
  ping: async () => "PONG",
  get: async (k: string) => redisStore.get(k) ?? null,
  set: async (k: string, v: string) => {
    redisStore.set(k, v);
    return "OK";
  },
  del: async (...keys: string[]) => {
    keys.forEach((k) => redisStore.delete(k));
    return keys.length;
  },
  getdel: async (k: string) => {
    const v = redisStore.get(k) ?? null;
    redisStore.delete(k);
    return v;
  },
  expire: async () => 1,
  mget: async (...keys: string[]) => keys.map((k) => redisStore.get(k) ?? null),
  incr: async (k: string) => {
    const next = Number(redisStore.get(k) ?? "0") + 1;
    redisStore.set(k, String(next));
    return next;
  },
  multi: () => {
    const operations: Array<() => void> = [];
    const chain = {
      set: (k: string, v: string) => {
        operations.push(() => redisStore.set(k, v));
        return chain;
      },
      del: (...keys: string[]) => {
        operations.push(() => keys.forEach((k) => redisStore.delete(k)));
        return chain;
      },
      sadd: (k: string, ...members: string[]) => {
        operations.push(() => {
          const set = new Set<string>(JSON.parse(redisStore.get(k) ?? "[]"));
          members.forEach((member) => set.add(member));
          redisStore.set(k, JSON.stringify([...set]));
        });
        return chain;
      },
      expire: () => {
        operations.push(() => undefined);
        return chain;
      },
      exec: async () => {
        operations.forEach((operation) => operation());
        return operations.length;
      },
    };
    return chain;
  },
  sadd: async (k: string, ...members: string[]) => {
    const set = new Set<string>(JSON.parse(redisStore.get(k) ?? "[]"));
    members.forEach((m) => set.add(m));
    redisStore.set(k, JSON.stringify([...set]));
    return members.length;
  },
  srem: async (k: string, ...members: string[]) => {
    const set = new Set<string>(JSON.parse(redisStore.get(k) ?? "[]"));
    members.forEach((m) => set.delete(m));
    redisStore.set(k, JSON.stringify([...set]));
    return members.length;
  },
  smembers: async (k: string) => JSON.parse(redisStore.get(k) ?? "[]") as string[],
  call: async (command: string, ...args: string[]) => {
    if (command === "SCRIPT" && args[0] === "LOAD") {
      return createHash("sha1").update(args[1]).digest("hex");
    }

    if (command === "EVALSHA") {
      const [keyCount, key, resetExpiry, windowMs] = args.slice(1);
      if (keyCount !== "1" || !key) throw new Error("Invalid rate-limit command");
      const now = Date.now();
      const expiresAt = rateLimitExpirations.get(key);
      if (expiresAt !== undefined && expiresAt <= now) {
        redisStore.delete(key);
        rateLimitExpirations.delete(key);
      }
      const totalHits = Number(redisStore.get(key) ?? "0") + 1;
      let remainingMs = (rateLimitExpirations.get(key) ?? 0) - now;
      if (remainingMs <= 0 || resetExpiry === "1") {
        remainingMs = Number(windowMs);
        rateLimitExpirations.set(key, now + remainingMs);
      }
      redisStore.set(key, String(totalHits));
      return [totalHits, remainingMs];
    }

    if (command === "DECR") {
      const key = args[0];
      if (key) {
        const remaining = Number(redisStore.get(key) ?? "0") - 1;
        redisStore.set(key, String(remaining));
        return remaining;
      }
    }

    if (command === "DEL") {
      const deleted = args.filter((key) => redisStore.delete(key)).length;
      args.forEach((key) => rateLimitExpirations.delete(key));
      return deleted;
    }

    throw new Error(`Unsupported fake Redis command: ${command}`);
  },
  on: () => undefined,
  eval: async (
    script: string,
    keyCount: number,
    firstKey: string,
    ...args: string[]
  ) => {
    if (keyCount === 1 && script.includes('redis.call("INCR"')) {
      const count = Number(redisStore.get(firstKey) ?? "0") + 1;
      redisStore.set(firstKey, String(count));
      return [count, args[0]];
    }

    const [
      sessionsKey,
      userId,
      sessionId,
      familyId,
      expectedHash,
      nextHash,
      timestamp,
      ttl,
      deviceId,
      graceMs,
    ] = args;
    const sessionKey = firstKey;
    const raw = redisStore.get(sessionKey);
    if (!raw) return 0;
    const session = JSON.parse(raw);
    if (
      session.userId !== userId ||
      session.sessionId !== sessionId ||
      session.tokenFamily !== familyId
    ) {
      return -1;
    }
    if (session.refreshJtiHash !== expectedHash) {
      const age = Date.now() - Number(session.refreshRotatedAtMs ?? 0);
      if (
        session.previousRefreshJtiHash === expectedHash &&
        session.refreshJtiHash === nextHash &&
        session.deviceId === deviceId &&
        age >= 0 &&
        age <= Number(graceMs)
      ) {
        return 2;
      }
      return -1;
    }
    session.previousRefreshJtiHash = expectedHash;
    session.refreshJtiHash = nextHash;
    session.rotatedAt = timestamp;
    session.refreshRotatedAtMs = Date.now();
    session.lastActiveAt = timestamp;
    redisStore.set(sessionKey, JSON.stringify(session));
    if (redisStore.has(sessionsKey)) {
      redisStore.set(sessionsKey, redisStore.get(sessionsKey) as string);
    }
    void ttl;
    return 1;
  },
};

let mongo: MongoMemoryServer;
export const startDb = async () => {
  mongo = await MongoMemoryServer.create();
  await mongoose.connect(mongo.getUri());
};
export const stopDb = async () => {
  await mongoose.disconnect();
  await mongo?.stop();
};

export const tokenFor = async (user: any) => {
  const { userCacheKey, userSessionKey, userSessionsKey } = await import("../utils/session");
  const { hashTokenId, newTokenId, signAccessToken } = await import("../utils/token");
  const userId = String(user._id);
  const sessionId = `s-${userId}`;
  const familyId = sessionId;
  const refreshJti = newTokenId();
  const now = new Date().toISOString();

  redisStore.set(
    userSessionKey(userId, sessionId),
    JSON.stringify({
      userId,
      sessionId,
      deviceId: "test-device",
      ipAddress: "",
      userAgent: "test",
      createdAt: now,
      lastActiveAt: now,
      tokenFamily: familyId,
      refreshJtiHash: hashTokenId(refreshJti),
    })
  );
  redisStore.set(userSessionsKey(userId), JSON.stringify([sessionId]));
  const cached = JSON.stringify(user);
  redisStore.set(userCacheKey(userId), cached);
  redisStore.set(userId, cached);
  return signAccessToken(userId, sessionId, familyId);
};
