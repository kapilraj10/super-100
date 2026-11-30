import express from "express";
import {
  approvePayment,
  createPaymentMethod,
  deletePayment,
  deletePaymentMethod,
  getActivePaymentMethods,
  getAdminPaymentMethods,
  getAdminPayments,
  getCoursePaymentStatus,
  getMyPayment,
  getMyPayments,
  getPlanPaymentStatus,
  rejectPayment,
  submitPayment,
  updatePaymentMethod,
} from "../controllers/payment.controller";
import { authorizeRoles, isAutheticated } from "../middleware/auth";
import {
  adminSensitiveLimiter,
  paymentInitiationLimiter,
  paymentVerificationLimiter,
} from "../utils/rateLimit";

const paymentRouter = express.Router();

// --- payment methods (QR) ---
paymentRouter.get("/get-payment-methods", getActivePaymentMethods);
paymentRouter.post(
  "/admin/create-payment-method",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  createPaymentMethod
);
paymentRouter.get(
  "/admin/get-payment-methods",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAdminPaymentMethods
);
paymentRouter.put(
  "/admin/update-payment-method/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  updatePaymentMethod
);
paymentRouter.delete(
  "/admin/delete-payment-method/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  deletePaymentMethod
);

// --- user payments ---
paymentRouter.post(
  "/submit-payment",
  isAutheticated,
  paymentInitiationLimiter,
  paymentVerificationLimiter,
  submitPayment
);
paymentRouter.get("/my-payments", isAutheticated, getMyPayments);
paymentRouter.get("/payments/:id", isAutheticated, getMyPayment);
paymentRouter.get(
  "/payment-status/:courseId",
  isAutheticated,
  getCoursePaymentStatus
);
paymentRouter.get(
  "/payment-status-plan/:planId",
  isAutheticated,
  getPlanPaymentStatus
);

// --- admin verification ---
paymentRouter.get(
  "/admin/get-payments",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAdminPayments
);
paymentRouter.post(
  "/admin/approve-payment/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  approvePayment
);
paymentRouter.post(
  "/admin/reject-payment/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  rejectPayment
);
paymentRouter.delete(
  "/admin/delete-payment/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  deletePayment
);

export default paymentRouter;
