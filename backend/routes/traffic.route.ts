import express from "express";
import {
  createIpBlock,
  getAdminSecurityAudit,
  getIpBlocks,
  getSecurityEvents,
  getTrafficIpDetails,
  getTrafficIps,
  getTrafficOverview,
  removeIpBlock,
} from "../controllers/traffic.controller";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import { requireSuperAdmin } from "../middleware/permissions";
import { adminSensitiveLimiter } from "../utils/rateLimit";

const trafficRouter = express.Router();
const authorizeTrafficConsole = [
  isAutheticated,
  authorizeRoles("admin"),
  requireSuperAdmin,
  adminSensitiveLimiter,
];

trafficRouter.get("/admin/traffic/overview", ...authorizeTrafficConsole, getTrafficOverview);
trafficRouter.get("/admin/traffic/ips", ...authorizeTrafficConsole, getTrafficIps);
trafficRouter.get("/admin/traffic/ips/:ip", ...authorizeTrafficConsole, getTrafficIpDetails);
trafficRouter.get("/admin/traffic/events", ...authorizeTrafficConsole, getSecurityEvents);
trafficRouter.get("/admin/traffic/blocks", ...authorizeTrafficConsole, getIpBlocks);
trafficRouter.post("/admin/traffic/blocks", ...authorizeTrafficConsole, createIpBlock);
trafficRouter.delete("/admin/traffic/blocks/:id", ...authorizeTrafficConsole, removeIpBlock);
trafficRouter.get("/admin/traffic/audit", ...authorizeTrafficConsole, getAdminSecurityAudit);

export default trafficRouter;
