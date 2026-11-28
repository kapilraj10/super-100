import express from "express";
import {
  activateUser,
  deleteMyAccount,
  deleteUser,
  forgotPassword,
  getAllUsers,
  getUserSessionsAdmin,
  removeUserSessionsAdmin,
  getUserInfo,
  loginUser,
  logoutUser,
  refreshTokenUser,
  registerPushToken,
  removePushToken,
  registrationUser,
  resendActivationOtp,
  resetPassword,
  updatePassword,
  updateProfilePicture,
  updateUserInfo,
  updateUserRole,
} from "../controllers/user.controller";
import { authorizeRoles, isAutheticated, optionalAuth } from "../middleware/auth";
import { strictLimiter } from "../utils/rateLimit";
const userRouter = express.Router();

userRouter.post("/registration", strictLimiter, registrationUser);

userRouter.post("/activate-user", strictLimiter, activateUser);

userRouter.post("/resend-activation-otp", strictLimiter, resendActivationOtp);

userRouter.post("/login", strictLimiter, loginUser);

userRouter.post("/forgot-password", strictLimiter, forgotPassword);

userRouter.post("/reset-password", strictLimiter, resetPassword);

userRouter.get("/refreshtoken", refreshTokenUser);

userRouter.get("/logout", optionalAuth, logoutUser);

userRouter.get("/me", isAutheticated, getUserInfo);

userRouter.post("/push-token", isAutheticated, registerPushToken);

userRouter.delete("/push-token", isAutheticated, removePushToken);

userRouter.put("/update-user-info",isAutheticated, updateUserInfo);

userRouter.put("/update-user-password", isAutheticated, updatePassword);

userRouter.put("/update-user-avatar", isAutheticated, updateProfilePicture);

userRouter.get(
  "/get-users",
  isAutheticated,
  authorizeRoles("admin"),
  getAllUsers
);

userRouter.put(
  "/update-user",
  isAutheticated,
  authorizeRoles("admin"),
  updateUserRole
);

userRouter.delete(
  "/delete-user/:id",
  isAutheticated,
  authorizeRoles("admin"),
  deleteUser
);

userRouter.get(
  "/admin/users/:id/sessions",
  isAutheticated,
  authorizeRoles("admin"),
  getUserSessionsAdmin
);
userRouter.delete(
  "/admin/users/:id/sessions",
  isAutheticated,
  authorizeRoles("admin"),
  removeUserSessionsAdmin
);
userRouter.delete(
  "/admin/users/:id/sessions/:sessionId",
  isAutheticated,
  authorizeRoles("admin"),
  removeUserSessionsAdmin
);

userRouter.delete(
  "/delete-my-account",
  isAutheticated,
  deleteMyAccount
);

export default userRouter;
