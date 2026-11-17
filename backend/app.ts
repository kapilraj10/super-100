require("dotenv").config();
import express, { NextFunction, Request, Response } from "express";
export const app = express();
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
import { rateLimit } from "express-rate-limit";
import connectDB from "./utils/db";
import { initSocketServer } from "./socketServer";
import { assertZoomConfig } from "./services/zoom.service";

// fail fast on boot when the Zoom credentials are missing
assertZoomConfig();

const allowedOrigins = [
  "https://super100.online",
  "https://apilms.kapilrajkc.com.np",
  "http://localhost:3000",
  ...(process.env.ORIGIN
    ? process.env.ORIGIN.split(",")
      .map((origin) => origin.trim())
      .filter(Boolean)
    : []),
];

// cors => cross origin resource sharing
// origin: process.env.ORIGIN,
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      callback(new Error(`Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  }),
);
// app.use(cors({ origin: process.env.ORIGIN, credentials: true, }))

// body parser — registered after cors so errors it raises (e.g. 413 payload
// too large) still carry CORS headers and reach the browser readably.
// course slides/notes arrive as base64 data-URLs, so this needs headroom.
app.use(express.json({ limit: "150mb" }));

// cookie parser
app.use(cookieParser());
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Super100 API is running"
  });
});

// api requests limit
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 300,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  handler: (req: Request, res: Response) => {
    res.status(429).json({
      success: false,
      message: "Too many requests, please try again later.",
    });
  },
});

// apply the limiter BEFORE routes so it actually protects them
app.use(limiter);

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
);

// testing api
app.get("/test", async (req: Request, res: Response, next: NextFunction) => {
  try {
    res.status(200).json({
      success: true,
      message: "API is working",
    });
  } catch (error) {
    next(error);
  }
});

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
