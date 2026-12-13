require("dotenv").config();
import express, { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
export const app = express();
app.set("trust proxy", false);
import http from "http";
import cors from "cors";
import cookieParser from "cookie-parser";
import { ErrorMiddleware } from "./middleware/error";
import userRouter from "./routes/user.route";
import courseRouter from "./routes/course.route";
import orderRouter from "./routes/order.route";
import notificationRouter from "./routes/notification.route";
import myNotificationRouter from "./routes/notificationUser.route";
import analyticsRouter from "./routes/analytics.route";
import layoutRouter from "./routes/layout.route";
import popupRouter from "./routes/popup.route";
import meetingRouter from "./routes/meeting.route";
import paymentRouter from "./routes/payment.route";
import quizRouter from "./routes/quiz.route";
import attemptRouter from "./routes/attempt.route";
import dashboardRouter from "./routes/dashboard.route";
import leaderboardRouter from "./routes/leaderboard.route";
import subscriptionRouter from "./routes/subscription.route";
import chatRouter from "./routes/chat.route";
import routineRouter from "./routes/routine.route";
import subjectRouter from "./routes/subject.route";
import aboutRouter from "./routes/about.route";
import trafficRouter from "./routes/traffic.route";
import { globalLimiter, rateLimitDiagnostics } from "./utils/rateLimit";
import connectDB from "./utils/db";
import { initSocketServer } from "./socketServer";
import { assertZoomConfig } from "./services/zoom.service";
import { assertR2Config } from "./services/r2Storage.service";
import { redirectPublicMedia } from "./controllers/media.controller";
import { csrfProtection, issueCsrfToken } from "./middleware/csrf";
import { isAllowedOrigin } from "./utils/originSecurity";
import { verifiedClientIpMiddleware } from "./utils/proxySecurity";
import { trafficCollector } from "./middleware/trafficCollector";
import { ipBlockEnforcement } from "./middleware/ipBlockEnforcement";
import { createApiSecurityHeaders } from "./middleware/securityHeaders";
import { redis } from "./utils/redis";
import {
  performanceDiagnosticsMiddleware,
  timeMiddleware,
} from "./utils/performanceDiagnostics";
import { isReady, isShuttingDown } from "./utils/lifecycle";

// fail fast on boot when the Zoom credentials are missing
assertZoomConfig();
assertR2Config();

app.use(performanceDiagnosticsMiddleware);
app.use(timeMiddleware("security-headers", createApiSecurityHeaders()));
app.use(timeMiddleware("verified-client-ip", verifiedClientIpMiddleware));
app.use(rateLimitDiagnostics);
app.use(timeMiddleware("traffic-collector", trafficCollector));

// cors => cross origin resource sharing
// origin: process.env.ORIGIN,
app.use(
  timeMiddleware(
    "cors",
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, false);
          return;
        }

        if (isAllowedOrigin(origin)) {
          callback(null, origin);
          return;
        }

        callback(new Error("Origin not allowed by CORS"));
      },
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-CSRF-Token"],
    })
  )
);
// app.use(cors({ origin: process.env.ORIGIN, credentials: true, }))

app.use(timeMiddleware("ip-block-enforcement", ipBlockEnforcement));
app.use(timeMiddleware("cookie-parser", cookieParser()));
app.use("/api/v1", timeMiddleware("rate-limit:global", globalLimiter));

// body parser — registered after cors so errors it raises (e.g. 413 payload
// too large) still carry CORS headers and reach the browser readably.
// Default is deliberately small; only course create/edit accepts base64
// slides/notes and therefore gets the large limit.
const parsePathList = (raw: string | undefined, fallback: string[]): string[] =>
  (raw || fallback.join(","))
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);

const defaultJsonLimit = process.env.JSON_BODY_LIMIT?.trim() || "1mb";
const mediaJsonLimit = process.env.MEDIA_JSON_BODY_LIMIT?.trim() || "15mb";
const largeJsonLimit = process.env.LARGE_JSON_BODY_LIMIT?.trim() || "150mb";
const mediaJsonPaths = parsePathList(process.env.MEDIA_JSON_BODY_PATHS, [
  "/api/v1/update-user-avatar",
  "/api/v1/create-layout",
  "/api/v1/edit-layout",
  "/api/v1/admin/about",
  "/api/v1/admin/team-member",
  "/api/v1/create-popup",
  "/api/v1/admin/cee-ranker",
  "/api/v1/admin/create-payment-method",
  "/api/v1/admin/update-payment-method",
  "/api/v1/submit-payment",
  "/api/v1/conversation/message",
]);
const largeJsonPaths = parsePathList(process.env.LARGE_JSON_BODY_PATHS, [
  "/api/v1/create-course",
  "/api/v1/edit-course",
  "/api/v1/admin/subjects",
  "/api/v1/admin/chapters",
  "/api/v1/admin/contents",
  "/api/v1/admin/routine",
]);
const matchesPath = (path: string, prefixes: string[]): boolean =>
  prefixes.some(
    (prefix) => path === prefix || path.startsWith(`${prefix}/`)
  );
const defaultJsonParser = express.json({ limit: defaultJsonLimit });
const mediaJsonParser = express.json({ limit: mediaJsonLimit });
const largeJsonParser = express.json({ limit: largeJsonLimit });
app.use((req, res, next) => {
  const path = req.path;
  const parser = matchesPath(path, largeJsonPaths)
    ? largeJsonParser
    : matchesPath(path, mediaJsonPaths)
      ? mediaJsonParser
      : defaultJsonParser;
  return parser(req, res, next);
});

app.use(timeMiddleware("csrf", csrfProtection));
app.get("/api/v1/csrf-token", issueCsrfToken);

// Liveness: the process is up. Readiness: dependencies are reachable *and*
// the process is not draining, so a load balancer removes it before exit.
app.get("/health/live", (_req, res) => {
  res.sendStatus(isShuttingDown() ? 503 : 200);
});
app.get("/health/ready", async (_req, res) => {
  if (!isReady()) {
    res.sendStatus(503);
    return;
  }
  if (mongoose.connection.readyState !== 1) {
    res.sendStatus(503);
    return;
  }

  try {
    await redis.ping();
    res.sendStatus(200);
  } catch {
    console.error("Readiness probe failed: Redis ping did not succeed");
    res.sendStatus(503);
  }
});
app.get("/api/v1/media/*", redirectPublicMedia);
app.get("/", globalLimiter, (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Super100 API is running"
  });
});

// routes
app.use(
  "/api/v1",
  userRouter,
  orderRouter,
  courseRouter,
  quizRouter,
  attemptRouter,
  dashboardRouter,
  leaderboardRouter,
  subscriptionRouter,
  notificationRouter,
  myNotificationRouter,
  analyticsRouter,
  layoutRouter,
  popupRouter,
  meetingRouter,
  paymentRouter,
  chatRouter,
  routineRouter,
  subjectRouter,
  aboutRouter,
  trafficRouter,
);

// testing api — development only; never expose a public echo endpoint in prod
if (process.env.NODE_ENV !== "production") {
  app.get(
    "/test",
    globalLimiter,
    async (_req: Request, res: Response, next: NextFunction) => {
      try {
        res.status(200).json({
          success: true,
          message: "API is working",
        });
      } catch (error) {
        next(error);
      }
    }
  );
}

// unknown route
app.all("*", (req: Request, res: Response, next: NextFunction) => {
  const err = new Error(`Route ${req.originalUrl} not found`) as any;
  err.statusCode = 404;
  next(err);
});

// middleware calls
app.use(ErrorMiddleware);

// Add error handling middleware for express
app.use((err: any, req: Request, res: Response, next: NextFunction) => {
  console.error("Express error:", err);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || "Internal server error",
  });
});

// Fallback startup if someone runs `ts-node app.ts` directly.
// Preferred startup remains: `npm run dev` (server.ts).
if (require.main === module) {
  const port = process.env.PORT || 8000;
  const server = http.createServer(app);
  initSocketServer(server);

  server.listen(port, () => {
    console.log(`Server is connected with port ${port}`);
    connectDB().catch((err) => {
      console.error("Database connection error:", err);
    });
  });
}
