import express, { NextFunction, Request, Response } from "express";
import {
  authenticateMobileMeetingToken,
  createMeeting,
  createMobileMeetingToken,
  deleteMeeting,
  getMeetings,
  joinMeeting,
  updateMeeting,
} from "../controllers/meeting.controller";
import { isAutheticated } from "../middleware/auth";
import { requireAdminPanel } from "../middleware/permissions";
import { adminSensitiveLimiter } from "../utils/rateLimit";

const meetingRouter = express.Router();

// the mobile WebView page authenticates /join with a one-time token instead
// of the user's session; everyone else uses the regular auth
const joinAuth = (req: Request, res: Response, next: NextFunction) =>
  req.body?.mobileToken
    ? authenticateMobileMeetingToken(req, res, next)
    : isAutheticated(req, res, next);

meetingRouter.post(
  "/meetings",
  isAutheticated,
  requireAdminPanel,
  adminSensitiveLimiter,
  createMeeting
);

meetingRouter.get("/meetings", isAutheticated, getMeetings);

meetingRouter.put(
  "/meetings/:id",
  isAutheticated,
  requireAdminPanel,
  adminSensitiveLimiter,
  updateMeeting
);

meetingRouter.delete(
  "/meetings/:id",
  isAutheticated,
  requireAdminPanel,
  adminSensitiveLimiter,
  deleteMeeting
);

meetingRouter.post("/meetings/:id/join", joinAuth, joinMeeting);

// opening the join URL in a browser tab sends a GET — say so instead of a
// misleading "route not found"
meetingRouter.all("/meetings/:id/join", (_req: Request, res: Response) => {
  res.set("Allow", "POST").status(405).json({
    success: false,
    message: "Use POST to join a meeting. Open the class from the website's Live Classes page instead.",
  });
});

meetingRouter.post("/meetings/:id/mobile-token", isAutheticated, createMobileMeetingToken);

export default meetingRouter;
