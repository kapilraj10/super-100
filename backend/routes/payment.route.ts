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

const paymentRouter = express.Router();

// --- payment methods (QR) ---
paymentRouter.get("/get-payment-methods", getActivePaymentMethods);
paymentRouter.post(
  "/admin/create-payment-method",
  isAutheticated,
  authorizeRoles("admin"),
  createPaymentMethod
);
paymentRouter.get(
  "/admin/get-payment-methods",
  isAutheticated,
  authorizeRoles("admin"),
  getAdminPaymentMethods
);
paymentRouter.put(
  "/admin/update-payment-method/:id",
  isAutheticated,
  authorizeRoles("admin"),
  updatePaymentMethod
);
paymentRouter.delete(
  "/admin/delete-payment-method/:id",
  isAutheticated,
  authorizeRoles("admin"),
  deletePaymentMethod
);

// --- user payments ---
paymentRouter.post(
  "/submit-payment",
  isAutheticated,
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
  getAdminPayments
);
paymentRouter.post(
  "/admin/approve-payment/:id",
  isAutheticated,
  authorizeRoles("admin"),
  approvePayment
);
paymentRouter.post(
  "/admin/reject-payment/:id",
  isAutheticated,
  authorizeRoles("admin"),
  rejectPayment
);
paymentRouter.delete(
  "/admin/delete-payment/:id",
  isAutheticated,
  authorizeRoles("admin"),
  deletePayment
);

export default paymentRouter;
