import express from "express";
import {
  activateUser,
  deleteMyAccount,
  deleteUser,
  getAllUsers,
  getUserInfo,
  loginUser,
  logoutUser,
  refreshTokenUser,
  registrationUser,
  resendActivationOtp,
  socialAuth,
  updatePassword,
  updateProfilePicture,
  updateUserInfo,
  updateUserRole,
} from "../controllers/user.controller";
import { authorizeRoles, isAutheticated, optionalAuth } from "../middleware/auth";
const userRouter = express.Router();

userRouter.post("/registration", registrationUser);

userRouter.post("/activate-user", activateUser);

userRouter.post("/resend-activation-otp", resendActivationOtp);

userRouter.post("/login",  loginUser);

userRouter.get("/refreshtoken", refreshTokenUser);

userRouter.get("/logout", optionalAuth, logoutUser);

userRouter.get("/me", isAutheticated, getUserInfo);

userRouter.post("/social-auth", socialAuth);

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

userRouter.delete(
  "/delete-my-account",
  isAutheticated,
  deleteMyAccount
);

export default userRouter;
