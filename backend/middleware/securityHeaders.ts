import helmet from "helmet";
import { RequestHandler } from "express";

export const createApiSecurityHeaders = (
  enableHsts = process.env.ENABLE_HSTS === "true"
): RequestHandler => {
  const applyHelmet = helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        baseUri: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: { policy: "same-origin-allow-popups" },
    crossOriginResourcePolicy: { policy: "cross-origin" },
    frameguard: { action: "deny" },
    hsts: enableHsts
      ? { maxAge: 31536000, includeSubDomains: false, preload: false }
      : false,
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
  });

  return (req, res, next) => {
    applyHelmet(req, res, (error?: unknown) => {
      if (error) return next(error);
      res.setHeader(
        "Permissions-Policy",
        "camera=(), microphone=(), geolocation=()"
      );
      next();
    });
  };
};
