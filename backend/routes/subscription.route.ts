import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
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
  initiateSubscriptionPayment
);
subscriptionRouter.post("/create-subscription", isAutheticated, createSubscription);

// admin
subscriptionRouter.post(
  "/create-plan",
  isAutheticated,
  authorizeRoles("admin"),
  createPlan
);
subscriptionRouter.put(
  "/edit-plan/:id",
  isAutheticated,
  authorizeRoles("admin"),
  editPlan
);
subscriptionRouter.delete(
  "/delete-plan/:id",
  isAutheticated,
  authorizeRoles("admin"),
  deletePlan
);

export default subscriptionRouter;
