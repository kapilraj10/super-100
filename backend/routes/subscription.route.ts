import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import {
  adminSensitiveLimiter,
  paymentInitiationLimiter,
  paymentVerificationLimiter,
} from "../utils/rateLimit";
import {
  createPlan,
  createSubscription,
  deletePlan,
  editPlan,
  getCurrentSubscription,
  getPlans,
  initiateSubscriptionPayment,
} from "../controllers/subscription.controller";

const subscriptionRouter = express.Router();

// public
subscriptionRouter.get("/plans", getPlans);

// user
subscriptionRouter.get("/subscription", isAutheticated, getCurrentSubscription);
subscriptionRouter.post(
  "/subscription/initiate-khalti",
  isAutheticated,
  paymentInitiationLimiter,
  initiateSubscriptionPayment
);
subscriptionRouter.post(
  "/create-subscription",
  isAutheticated,
  paymentVerificationLimiter,
  createSubscription
);

// admin
subscriptionRouter.post(
  "/create-plan",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  createPlan
);
subscriptionRouter.put(
  "/edit-plan/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  editPlan
);
subscriptionRouter.delete(
  "/delete-plan/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  deletePlan
);

export default subscriptionRouter;
