import { randomUUID } from "crypto";
import { Request, Response } from "express";
import { JwtPayload } from "jsonwebtoken";
import { redis } from "./redis";


export interface AuthTokenPayload extends JwtPayload {
  id: string;
  sessionId: string;
}


export const userSessionsKey = (userId: string) => `user:${userId}:sessions`;

export const userSessionKey = (userId: string, sessionId: string) =>
  `user:${userId}:session:${sessionId}`;

const refreshTokenExpire = parseInt(
  process.env.REFRESH_TOKEN_EXPIRE || "1200",
  10
);
export const SESSION_TTL_SECONDS = refreshTokenExpire * 24 * 60 * 60;

export interface UserSession {
  userId: string;
  sessionId: string;
  deviceId: string;
  ipAddress: string;
  userAgent: string;
  createdAt: string;
  lastActiveAt: string;
}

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
  await redis.sadd(userSessionsKey(userId), sessionId);
};

export const getUserSession = async (
  userId: string,
  sessionId: string
): Promise<UserSession | null> => {
  const raw = await redis.get(userSessionKey(userId, sessionId));
  if (!raw) return null;
  return JSON.parse(raw) as UserSession;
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
