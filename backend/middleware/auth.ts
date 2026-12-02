import { Request, Response, NextFunction, RequestHandler } from "express";
import { CatchAsyncError } from "./catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import { updateAccessToken } from "../controllers/user.controller";
import { getCachedUser, getOwnedSession } from "../utils/session";
import { verifyAccessToken } from "../utils/token";
import { isAllowedOrigin } from "../utils/originSecurity";
import { timeMiddleware } from "../utils/performanceDiagnostics";

// authenticated user — supports Authorization: Bearer header (mobile) and cookies (web)
const authenticatedMiddleware = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.split(" ")[1]
        : undefined;

    const access_token = (bearerToken || req.cookies.access_token) as string;

    if (!access_token) {
      if (!bearerToken && req.cookies.refresh_token) {
        try {
          await updateAccessToken(req, res, next);
          return;
        } catch (refreshError) {
          return next(refreshError);
        }
      }
      return next(new ErrorHandler("Please login to access this resource", 401));
    }

    let decoded: ReturnType<typeof verifyAccessToken>;
    try {
      decoded = verifyAccessToken(access_token);
    } catch (error: any) {
      if (error?.name === "TokenExpiredError") {
        // mobile clients refresh via /refreshtoken using their stored refresh token
        if (bearerToken) {
          return next(new ErrorHandler("Access token expired", 401));
        }
        try {
          await updateAccessToken(req, res, next);
          return; // updateAccessToken ends the response chain on failure
        } catch (refreshError) {
          return next(refreshError);
        }
      }
      return next(new ErrorHandler("Invalid access token", 401));
    }

    if (!decoded?.id || !decoded?.sessionId) {
      return next(new ErrorHandler("Please login to access this resource", 401));
    }

    // the server-side session is the source of truth — a valid JWT whose
    // session was revoked/expired must NOT authenticate the request
    let session: Awaited<ReturnType<typeof getOwnedSession>> = null;
    let user: any = null;
    try {
      session = await getOwnedSession(decoded.id, decoded.sessionId);
      user = session ? await getCachedUser(decoded.id) : null;
    } catch (redisError) {
      console.error("Redis error in authentication:", redisError);
      return next(
        new ErrorHandler("Session service unavailable, please try again", 503)
      );
    }

    if (!session) {
      return next(
        new ErrorHandler("Your session has expired or you have been logged out.", 401)
      );
    }

    if (!user) {
      return next(new ErrorHandler("Please login to access this resource", 401));
    }

    req.user = user;
    req.sessionId = decoded.sessionId;
    next();
  }
);
export const isAutheticated = timeMiddleware(
  "authentication",
  authenticatedMiddleware
);

// validate user role
export const authorizeRoles = (...roles: string[]) => {
  const authorize: RequestHandler = (req, res, next) => {
    if (!roles.includes(req.user?.role || "")) {
      return next(
        new ErrorHandler(
          `Role: ${req.user?.role} is not allowed to access this resource`,
          403
        )
      );
    }
    next();
  };
  return timeMiddleware("role-authorization", authorize);
};

export const protectLogout = (
  req: Request,
  _res: Response,
  next: NextFunction
) => {
  const authorization = req.headers.authorization;
  if (authorization?.startsWith("Bearer ")) return next();

  if (!req.cookies?.access_token && !req.cookies?.refresh_token) return next();

  const origin = req.get("origin");

  if (
    !origin ||
    !isAllowedOrigin(origin) ||
    req.get("sec-fetch-site") === "cross-site"
  ) {
    return next(new ErrorHandler("Cross-site logout request rejected", 403));
  }
  next();
};

export const rejectLegacyLogout = (_req: Request, res: Response) => {
  res.setHeader("Allow", "POST");
  return res.status(405).json({
    success: false,
    message: "Logout requires POST",
  });
};

// attach req.user when a valid token is present, but never block the request.
// used by public endpoints that personalise their response (e.g. leaderboard rank)
const optionalAuthenticationMiddleware = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization;
      const bearerToken =
        authHeader && authHeader.startsWith("Bearer ")
          ? authHeader.split(" ")[1]
          : undefined;

      const access_token = (bearerToken || req.cookies.access_token) as string;
      if (!access_token) return next();

      const decoded = verifyAccessToken(access_token);

      if (!decoded?.id || !decoded?.sessionId) return next();

      const session = await getOwnedSession(decoded.id, decoded.sessionId);
      if (!session) return next();

      const user = await getCachedUser(decoded.id);
      if (user) {
        req.user = user;
        req.sessionId = decoded.sessionId;
      }
      next();
    } catch {
      // anonymous request — public endpoints must still work
      next();
    }
  }
);
export const optionalAuth = timeMiddleware(
  "optional-authentication",
  optionalAuthenticationMiddleware
);
