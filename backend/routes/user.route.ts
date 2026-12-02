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
  getPlaybackPreferences,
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
  updatePlaybackPreferences,
  updateUserRole,
} from "../controllers/user.controller";
import {
  authorizeRoles,
  isAutheticated,
  protectLogout,
  rejectLegacyLogout,
} from "../middleware/auth";
import {
  adminSensitiveLimiter,
  loginLimiter,
  otpLimiter,
  passwordResetLimiter,
  refreshLimiter,
  registrationLimiter,
  uploadLimiter,
} from "../utils/rateLimit";
const userRouter = express.Router();

userRouter.post("/registration", registrationLimiter, registrationUser);

userRouter.post("/activate-user", otpLimiter, activateUser);

userRouter.post("/resend-activation-otp", otpLimiter, resendActivationOtp);

userRouter.post("/login", loginLimiter, loginUser);

userRouter.post("/forgot-password", passwordResetLimiter, forgotPassword);

userRouter.post("/reset-password", passwordResetLimiter, resetPassword);

userRouter.post("/refreshtoken", refreshLimiter, refreshTokenUser);
userRouter.get("/refreshtoken", (_req, res) => {
  res.setHeader("Allow", "POST");
  res.status(405).json({
    success: false,
    message: "Refresh requires POST",
  });
});

userRouter.get("/logout", rejectLegacyLogout);
userRouter.post("/logout", protectLogout, logoutUser);

userRouter.get("/me", isAutheticated, getUserInfo);
userRouter.get("/playback-preferences", isAutheticated, getPlaybackPreferences);
userRouter.put("/playback-preferences", isAutheticated, updatePlaybackPreferences);

userRouter.post("/push-token", isAutheticated, registerPushToken);

userRouter.delete("/push-token", isAutheticated, removePushToken);

userRouter.put("/update-user-info",isAutheticated, updateUserInfo);

userRouter.put("/update-user-password", isAutheticated, updatePassword);

userRouter.put(
  "/update-user-avatar",
  isAutheticated,
  uploadLimiter,
  updateProfilePicture
);

userRouter.get(
  "/get-users",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getAllUsers
);

userRouter.put(
  "/update-user",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  updateUserRole
);

userRouter.delete(
  "/delete-user/:id",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  deleteUser
);

userRouter.get(
  "/admin/users/:id/sessions",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  getUserSessionsAdmin
);
userRouter.delete(
  "/admin/users/:id/sessions",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  removeUserSessionsAdmin
);
userRouter.delete(
  "/admin/users/:id/sessions/:sessionId",
  isAutheticated,
  authorizeRoles("admin"),
  adminSensitiveLimiter,
  removeUserSessionsAdmin
);

userRouter.delete(
  "/delete-my-account",
  isAutheticated,
  deleteMyAccount
);

export default userRouter;
