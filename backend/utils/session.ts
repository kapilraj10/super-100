import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { redis } from "./redis";
import { hashTokenId, REFRESH_TOKEN_TTL_SECONDS } from "./token";

export type { AuthTokenPayload } from "./token";

export const userCacheKey = (userId: string) => `user:cache:${userId}`;
export const userSessionsKey = (userId: string) => `user:${userId}:sessions`;

export const userSessionKey = (userId: string, sessionId: string) =>
  `user:${userId}:session:${sessionId}`;

export const getCachedUser = async (userId: string): Promise<any | null> => {
  const cached =
    (await redis.get(userCacheKey(userId))) ?? (await redis.get(userId));
  return cached ? JSON.parse(cached) : null;
};

export const setCachedUser = async (
  userId: string,
  user: any,
  ttlSeconds = 7 * 24 * 60 * 60
): Promise<void> => {
  const payload = { ...(user?.toJSON?.() ?? user) } as Record<string, any>;
  delete payload.password;
  await redis.set(userCacheKey(userId), JSON.stringify(payload), "EX", ttlSeconds);
};

export const deleteCachedUser = async (userId: string): Promise<void> => {
  await redis.del(userCacheKey(userId), userId);
};

export const SESSION_TTL_SECONDS = REFRESH_TOKEN_TTL_SECONDS;

export interface UserSession {
  userId: string;
  sessionId: string;
  deviceId: string;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  lastActiveAt: string;
  tokenFamily?: string;
  refreshJtiHash?: string;
  previousRefreshJtiHash?: string;
  refreshRotatedAtMs?: number;
  rotatedAt?: string;
}

export const REFRESH_CONCURRENCY_GRACE_MS = 10_000;

const isProduction = process.env.NODE_ENV === "production";

const deviceIdOptions = {
  httpOnly: true,
  secure: isProduction,
  sameSite: isProduction ? ("none" as const) : ("lax" as const),
  maxAge: 365 * 24 * 60 * 60 * 1000,
};

export const resolveDeviceId = (req: Request, res: Response): string => {
  const headerDeviceId = req.headers["x-device-id"];
  if (headerDeviceId && typeof headerDeviceId === "string") {
    return headerDeviceId;
  }

  const cookieDeviceId = req.cookies?.device_id;
  if (cookieDeviceId && typeof cookieDeviceId === "string") {
    return cookieDeviceId;
  }

  const deviceId = randomUUID();
  res.cookie("device_id", deviceId, deviceIdOptions);
  return deviceId;
};

export const createUserSession = async (
  userId: string,
  sessionId: string,
  deviceId: string,
  ipAddress: string,
  userAgent: string
): Promise<void> => {
  const now = new Date().toISOString();
  const session: UserSession = {
    userId,
    sessionId,
    deviceId,
    ipAddress,
    userAgent,
    createdAt: now,
    lastActiveAt: now,
  };

  await redis.set(
    userSessionKey(userId, sessionId),
    JSON.stringify(session),
    "EX",
    SESSION_TTL_SECONDS
  );
  await redis
    .multi()
    .sadd(userSessionsKey(userId), sessionId)
    .expire(userSessionsKey(userId), SESSION_TTL_SECONDS)
    .exec();
};

export const getUserSession = async (
  userId: string,
  sessionId: string
): Promise<UserSession | null> => {
  const raw = await redis.get(userSessionKey(userId, sessionId));
  if (!raw) return null;
  return JSON.parse(raw) as UserSession;
};

export const getOwnedSession = async (
  userId: string,
  sessionId: string
): Promise<UserSession | null> => {
  const session = await getUserSession(userId, sessionId);
  return session && String(session.userId) === String(userId) ? session : null;
};

export const getSessionUser = async (userId: string, sessionId: string) => {
  const [rawSession, cachedUser, legacyUser] = await redis.mget(
    userSessionKey(userId, sessionId), userCacheKey(userId), userId,
  );
  const session: UserSession | null = rawSession ? JSON.parse(rawSession) : null;
  if (!session || String(session.userId) !== String(userId)) return { session: null, user: null };
  const rawUser = cachedUser ?? legacyUser;
  return { session, user: rawUser ? JSON.parse(rawUser) : null };
};

export const setSessionRefreshState = async (
  userId: string,
  sessionId: string,
  familyId: string,
  jti: string
): Promise<void> => {
  const session = await getUserSession(userId, sessionId);
  if (!session) return;
  session.tokenFamily = familyId;
  session.refreshJtiHash = hashTokenId(jti);
  delete session.previousRefreshJtiHash;
  delete session.refreshRotatedAtMs;
  session.rotatedAt = new Date().toISOString();
  await redis.set(
    userSessionKey(userId, sessionId),
    JSON.stringify(session),
    "EX",
    SESSION_TTL_SECONDS
  );
  await redis.expire(userSessionsKey(userId), SESSION_TTL_SECONDS);
};

export const rotateSessionRefreshToken = async (
  userId: string,
  sessionId: string,
  familyId: string,
  expectedJtiHash: string | undefined,
  nextJti: string,
  deviceId: string
): Promise<"ok" | "concurrent" | "reuse" | null> => {
  const key = userSessionKey(userId, sessionId);
  if (!expectedJtiHash || typeof (redis as any).eval !== "function") {
    throw new Error("Atomic refresh-token rotation is unavailable");
  }

  const timestamp = new Date().toISOString();
  const script = `
    local raw = redis.call("GET", KEYS[1])
    if not raw then return 0 end
    local session = cjson.decode(raw)
    if session.userId ~= ARGV[1] or session.sessionId ~= ARGV[2] then return -1 end
    if session.tokenFamily ~= ARGV[3] then return -1 end
    local redisTime = redis.call("TIME")
    local nowMs = tonumber(redisTime[1]) * 1000 + math.floor(tonumber(redisTime[2]) / 1000)
    if session.refreshJtiHash ~= ARGV[4] then
      local rotatedAtMs = tonumber(session.refreshRotatedAtMs or "0")
      if session.previousRefreshJtiHash == ARGV[4]
        and session.refreshJtiHash == ARGV[5]
        and session.deviceId == ARGV[8]
        and rotatedAtMs > 0
        and nowMs >= rotatedAtMs
        and nowMs - rotatedAtMs <= tonumber(ARGV[9]) then
        return 2
      end
      return -1
    end
    session.previousRefreshJtiHash = ARGV[4]
    session.refreshJtiHash = ARGV[5]
    session.rotatedAt = ARGV[6]
    session.refreshRotatedAtMs = nowMs
    session.lastActiveAt = ARGV[6]
    redis.call("SET", KEYS[1], cjson.encode(session), "EX", ARGV[7])
    redis.call("EXPIRE", KEYS[2], ARGV[7])
    return 1
  `;
  const result = Number(
    await (redis as any).eval(
      script,
      2,
      key,
      userSessionsKey(userId),
      String(userId),
      String(sessionId),
      String(familyId),
      expectedJtiHash,
      hashTokenId(nextJti),
      timestamp,
      String(SESSION_TTL_SECONDS),
      deviceId,
      String(REFRESH_CONCURRENCY_GRACE_MS)
    )
  );
  if (result === 1) return "ok";
  if (result === 2) return "concurrent";
  if (result === -1) return "reuse";
  return null;
};

export const revokeTokenFamily = async (
  userId: string,
  familyId: string
): Promise<void> => {
  const sessions = await listUserSessions(userId);
  for (const session of sessions) {
    if ((session.tokenFamily ?? session.sessionId) === familyId) {
      await deleteUserSession(userId, session.sessionId);
    }
  }
  await deleteCachedUser(userId);
};

export const touchUserSession = async (
  userId: string,
  sessionId: string
): Promise<void> => {
  const session = await getUserSession(userId, sessionId);
  if (!session) return;
  session.lastActiveAt = new Date().toISOString();
  await redis.set(
    userSessionKey(userId, sessionId),
    JSON.stringify(session),
    "EX",
    SESSION_TTL_SECONDS
  );
  await redis.expire(userSessionsKey(userId), SESSION_TTL_SECONDS);
};

export const deleteUserSession = async (
  userId: string,
  sessionId: string
): Promise<void> => {
  await redis.srem(userSessionsKey(userId), sessionId);
  await redis.del(userSessionKey(userId, sessionId));
};

// Remove every live session for a user (account deletion / admin removal).
export const deleteAllUserSessions = async (userId: string): Promise<void> => {
  const members = await redis.smembers(userSessionsKey(userId));
  if (members.length > 0) {
    await redis.del(
      ...members.map((sessionId) => userSessionKey(userId, sessionId))
    );
  }
  await redis.del(userSessionsKey(userId));
};

// One active session per account. Stale registry members (session TTL expired)
// are cleaned up on the way so a dead session can never block a re-login.
// A live session from the SAME device does not block: it is replaced, so a
// user whose app lost its tokens (reinstall, cleared storage) can sign back in
// on that device instead of being locked out until the session expires.
export const userHasActiveSession = async (
  userId: string,
  deviceId?: string
): Promise<boolean> => {
  const members = await redis.smembers(userSessionsKey(userId));
  if (members.length === 0) return false;

  let blocked = false;
  for (const sessionId of members) {
    const session = await getUserSession(userId, sessionId);
    if (!session) {
      await redis.srem(userSessionsKey(userId), sessionId);
      continue;
    }
    if (deviceId && session.deviceId === deviceId) {
      await deleteUserSession(userId, sessionId);
      continue;
    }
    blocked = true;
  }
  return blocked;
};

// every live session of a user, newest activity first (stale ids are pruned)
export const listUserSessions = async (userId: string): Promise<UserSession[]> => {
  const members = await redis.smembers(userSessionsKey(userId));
  const sessions: UserSession[] = [];
  for (const sessionId of members) {
    const session = await getUserSession(userId, sessionId);
    if (!session) {
      await redis.srem(userSessionsKey(userId), sessionId);
      continue;
    }
    sessions.push({ ...session, sessionId });
  }
  return sessions.sort((a, b) =>
    String(b.lastActiveAt ?? "").localeCompare(String(a.lastActiveAt ?? ""))
  );
};
