import { createHmac, randomBytes, timingSafeEqual } from "crypto";
import { NextFunction, Request, RequestHandler, Response } from "express";
import { getRequestOrigin, isAllowedOrigin } from "../utils/originSecurity";

const TOKEN_TTL_MS = 30 * 60 * 1000;
const CSRF_COOKIE = "csrf_token";
const isProduction = process.env.NODE_ENV === "production";

export const getCsrfCookieOptions = (
  production = isProduction
) => ({
  httpOnly: true,
  secure: production,
  sameSite: production ? ("none" as const) : ("lax" as const),
  path: "/",
  maxAge: TOKEN_TTL_MS,
});

const csrfSecret = (): string => {
  const secret = process.env.CSRF_SECRET || process.env.ACCESS_TOKEN;
  if (!secret) throw new Error("CSRF_SECRET or ACCESS_TOKEN must be configured");
  return secret;
};

const signPayload = (payload: string): string =>
  createHmac("sha256", csrfSecret())
    .update(`super100:csrf:v1:${payload}`)
    .digest("base64url");

export const createCsrfToken = (now = Date.now()): string => {
  const payload = `${now}.${randomBytes(32).toString("base64url")}`;
  return `${payload}.${signPayload(payload)}`;
};

export const isValidCsrfToken = (token: string, now = Date.now()): boolean => {
  const parts = token.split(".");
  if (parts.length !== 3 || !/^\d+$/.test(parts[0])) return false;
  const [timestamp, nonce, signature] = parts;
  if (
    !/^[A-Za-z0-9_-]{43}$/.test(nonce) ||
    !/^[A-Za-z0-9_-]{43}$/.test(signature)
  ) {
    return false;
  }

  const issuedAt = Number(timestamp);
  if (!Number.isSafeInteger(issuedAt) || issuedAt > now || now - issuedAt > TOKEN_TTL_MS) {
    return false;
  }

  const expected = Buffer.from(signPayload(`${timestamp}.${nonce}`), "base64url");
  const provided = Buffer.from(signature, "base64url");
  return expected.length === provided.length && timingSafeEqual(expected, provided);
};

export const issueCsrfToken: RequestHandler = (
  req: Request,
  res: Response
) => {
  res.setHeader("Cache-Control", "no-store, private");
  res.setHeader("Pragma", "no-cache");
  const existing = req.cookies?.[CSRF_COOKIE];
  const token =
    typeof existing === "string" && isValidCsrfToken(existing)
      ? existing
      : createCsrfToken();

  res.cookie(CSRF_COOKIE, token, getCsrfCookieOptions());
  res.status(200).json({ success: true, csrfToken: token });
};

const isUnsafeMethod = (method: string): boolean =>
  ["POST", "PUT", "PATCH", "DELETE"].includes(method.toUpperCase());

const rejectRequest = (res: Response, code: string, message: string) =>
  res.status(403).json({ success: false, code, message });

const matchesToken = (cookieToken: string, headerToken: string): boolean => {
  const cookieBytes = Buffer.from(cookieToken);
  const headerBytes = Buffer.from(headerToken);
  return (
    cookieBytes.length === headerBytes.length &&
    timingSafeEqual(cookieBytes, headerBytes)
  );
};

export const csrfProtection = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!isUnsafeMethod(req.method)) {
    next();
    return;
  }

  const origin = getRequestOrigin(req.get("origin"), req.get("referer"));
  const hasAuthCookie = Boolean(
    req.cookies?.access_token || req.cookies?.refresh_token
  );

  if (origin && !isAllowedOrigin(origin)) {
    rejectRequest(
      res,
      "CSRF_ORIGIN_REJECTED",
      "Request origin is not allowed"
    );
    return;
  }

  if (!origin && hasAuthCookie) {
    rejectRequest(
      res,
      "CSRF_ORIGIN_REQUIRED",
      "A valid request origin is required"
    );
    return;
  }

  if (hasAuthCookie) {
    const cookieToken = req.cookies?.[CSRF_COOKIE];
    const headerToken = req.get("x-csrf-token");
    if (
      typeof cookieToken !== "string" ||
      typeof headerToken !== "string" ||
      !matchesToken(cookieToken, headerToken) ||
      !isValidCsrfToken(cookieToken)
    ) {
      rejectRequest(
        res,
        "CSRF_TOKEN_REJECTED",
        "A valid CSRF token is required"
      );
      return;
    }
  }

  next();
};
