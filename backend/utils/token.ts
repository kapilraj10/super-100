require("dotenv").config();
import { createHash, createHmac, createSecretKey, KeyObject, randomUUID } from "crypto";
import jwt, { JwtPayload, Secret, VerifyOptions } from "jsonwebtoken";
import type { Request } from "express";

export interface AuthTokenPayload extends JwtPayload {
  id: string;
  sessionId: string;
  jti?: string;
  family?: string;
}

export const TOKEN_ALGORITHM = "HS256" as const;
export const TOKEN_ISSUER = process.env.JWT_ISSUER || "super100";
export const TOKEN_AUDIENCE = process.env.JWT_AUDIENCE || "super100-api";

const readPositiveInt = (name: string, fallback: number): number => {
  const raw = process.env[name];
  if (!raw) return fallback;
  const value = Number(raw);
  return Number.isInteger(value) && value > 0 ? value : fallback;
};

export const ACCESS_TOKEN_TTL_SECONDS = readPositiveInt("ACCESS_TOKEN_EXPIRE", 5) * 60;
export const REFRESH_TOKEN_TTL_SECONDS =
  readPositiveInt("REFRESH_TOKEN_EXPIRE", 5) * 24 * 60 * 60;

const verifyOptions: VerifyOptions = {
  algorithms: [TOKEN_ALGORITHM],
  issuer: TOKEN_ISSUER,
  audience: TOKEN_AUDIENCE,
};

const accessKey = { source: undefined as string | undefined, key: undefined as KeyObject | undefined };
const refreshKey = { source: undefined as string | undefined, key: undefined as KeyObject | undefined };
const hmacKey = (source: string | undefined, cached: typeof accessKey): Secret => {
  if (source !== cached.source) {
    cached.source = source;
    cached.key = source ? createSecretKey(Buffer.from(source)) : undefined;
  }
  return cached.key as Secret;
};
const accessSecret = () => hmacKey(process.env.ACCESS_TOKEN, accessKey);
const refreshSecret = () => hmacKey(process.env.REFRESH_TOKEN, refreshKey);

export const newTokenId = (): string => randomUUID();

export const deriveRotatedRefreshTokenId = (
  userId: string,
  sessionId: string,
  familyId: string,
  previousJti: string
): string => {
  const secret = process.env.REFRESH_TOKEN;
  if (!secret) throw new Error("REFRESH_TOKEN is not configured");
  return createHmac("sha256", secret)
    .update(
      `super100:refresh-rotation:v1\u0000${userId}\u0000${sessionId}\u0000${familyId}\u0000${previousJti}`
    )
    .digest("hex");
};

export const hashTokenId = (jti: string): string =>
  createHash("sha256").update(jti).digest("hex");

export const signAccessToken = (
  userId: string,
  sessionId: string,
  familyId: string = sessionId
): string =>
  jwt.sign(
    { id: String(userId), sessionId, family: familyId, jti: newTokenId() },
    accessSecret(),
    {
      algorithm: TOKEN_ALGORITHM,
      issuer: TOKEN_ISSUER,
      audience: TOKEN_AUDIENCE,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    }
  );

export const signRefreshToken = (
  userId: string,
  sessionId: string,
  familyId: string = sessionId,
  jti: string = newTokenId()
): string =>
  jwt.sign(
    { id: String(userId), sessionId, family: familyId, jti },
    refreshSecret(),
    {
      algorithm: TOKEN_ALGORITHM,
      issuer: TOKEN_ISSUER,
      audience: TOKEN_AUDIENCE,
      expiresIn: REFRESH_TOKEN_TTL_SECONDS,
    }
  );

export const verifyAccessToken = (token: string): AuthTokenPayload =>
  verifyToken(token, accessSecret());

const verifiedAccess = new WeakMap<Request, { token: string; payload: AuthTokenPayload }>();
export const verifyRequestAccessToken = (req: Request, token: string): AuthTokenPayload => {
  const verified = verifiedAccess.get(req);
  if (verified?.token === token) return verified.payload;
  const payload = verifyAccessToken(token);
  verifiedAccess.set(req, { token, payload });
  return payload;
};

export const verifyRefreshToken = (token: string): AuthTokenPayload =>
  verifyToken(token, refreshSecret(), true);

const verifyToken = (
  token: string,
  secret: Secret,
  requireRefreshClaims = false
): AuthTokenPayload => {
  const decoded = jwt.verify(token, secret, verifyOptions);
  if (typeof decoded === "string") {
    throw new jwt.JsonWebTokenError("Token payload is invalid");
  }
  const payload = decoded as JwtPayload & {
    id?: unknown;
    sessionId?: unknown;
    jti?: unknown;
    family?: unknown;
  };
  if (
    typeof payload.id !== "string" ||
    !payload.id ||
    typeof payload.sessionId !== "string" ||
    !payload.sessionId ||
    !Number.isInteger(payload.exp) ||
    Number(payload.exp) <= Math.floor(Date.now() / 1000)
  ) {
    throw new jwt.JsonWebTokenError("Token is missing required claims");
  }
  if (
    requireRefreshClaims &&
    (typeof payload.jti !== "string" ||
      !payload.jti ||
      typeof payload.family !== "string" ||
      !payload.family)
  ) {
    throw new jwt.JsonWebTokenError("Refresh token is missing rotation claims");
  }
  return payload as AuthTokenPayload;
};
