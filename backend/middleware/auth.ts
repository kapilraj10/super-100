import { Request, Response, NextFunction } from "express";
import { CatchAsyncError } from "./catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import jwt, { JwtPayload } from "jsonwebtoken";
import { redis } from "../utils/redis";
import { updateAccessToken } from "../controllers/user.controller";

// authenticated user — supports Authorization: Bearer header (mobile) and cookies (web)
export const isAutheticated = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    const bearerToken =
      authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.split(" ")[1]
        : undefined;

    const access_token = (bearerToken || req.cookies.access_token) as string;

    if (!access_token) {
      return next(new ErrorHandler("Please login to access this resource", 401));
    }

    let decoded: JwtPayload;
    try {
      // verify signature — decode() alone accepts forged tokens
      decoded = jwt.verify(
        access_token,
        process.env.ACCESS_TOKEN as string
      ) as JwtPayload;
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

    if (!decoded?.id) {
      return next(new ErrorHandler("Please login to access this resource", 401));
    }

    let user: string | null = null;
    try {
      user = await redis.get(decoded.id);
    } catch (redisError) {
      // Redis outage must not masquerade as an invalid request (400)
      console.error("Redis error in authentication:", redisError);
      return next(
        new ErrorHandler("Session service unavailable, please try again", 503)
      );
    }

    if (!user) {
      return next(new ErrorHandler("Please login to access this resource", 401));
    }

    req.user = JSON.parse(user);
    next();
  }
);

// validate user role
export const authorizeRoles = (...roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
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
};

// attach req.user when a valid token is present, but never block the request.
// used by public endpoints that personalise their response (e.g. leaderboard rank)
export const optionalAuth = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization;
      const bearerToken =
        authHeader && authHeader.startsWith("Bearer ")
          ? authHeader.split(" ")[1]
          : undefined;

      const access_token = (bearerToken || req.cookies.access_token) as string;
      if (!access_token) return next();

      const decoded = jwt.verify(
        access_token,
        process.env.ACCESS_TOKEN as string
      ) as JwtPayload;

      if (!decoded?.id) return next();

      const user = await redis.get(decoded.id);
      if (user) {
        req.user = JSON.parse(user);
      }
      next();
    } catch {
      // anonymous request — public endpoints must still work
      next();
    }
  }
);
