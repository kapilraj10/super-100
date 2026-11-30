import express from "express";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import {
  adminSensitiveLimiter,
  paymentInitiationLimiter,
  paymentVerificationLimiter,
} from "../utils/rateLimit";
import {
  createOrder,
  getAllOrders,
  initiateKhaltiPayment,
} from "../controllers/order.controller";
const orderRouter = express.Router();

orderRouter.post(
  "/create-order",
  isAutheticated,
  paymentVerificationLimiter,
  createOrder
);

orderRouter.get(
  "/get-orders",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAllOrders
);

orderRouter.post(
  "/payment/initiate-khalti",
  isAutheticated,
  paymentInitiationLimiter,
  initiateKhaltiPayment
);

export default orderRouter;
