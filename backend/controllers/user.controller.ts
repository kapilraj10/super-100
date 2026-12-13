require("dotenv").config();
import { randomUUID } from "crypto";
import { Request, Response, NextFunction } from "express";
import userModel from "../models/user.model";
import ErrorHandler from "../utils/ErrorHandler";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import {
  accessTokenOptions,
  clearAuthCookies,
  refreshTokenOptions,
  sendToken,
} from "../utils/jwt";
import {
  DEFAULT_PLAYBACK_PREFERENCES,
  PLAYBACK_QUALITIES,
  PLAYBACK_RATES,
  PlaybackPreferences,
} from "../models/user.model";
import { redis } from "../utils/redis";
import { getVerifiedClientIp } from "../utils/proxySecurity";
import {
  getAllUsersService,
  getUserById,
  updateUserRoleService,
} from "../services/user.service";
import { uploadMedia, deleteMedia } from "../utils/media";
import AttemptModel from "../models/attempt.model";
import ConversationModel from "../models/conversation.Model";
import CourseProgressModel from "../models/progress.model";
import MessageModel from "../models/message.Model";
import NotificationModel from "../models/notification.Model";
import OrderModel from "../models/order.Model";
import PaymentModel from "../models/payment.model";
import StudyActivityModel from "../models/studyActivity.model";
import StudySessionModel from "../models/studySession.model";
import SubscriptionModel from "../models/subscription.model";
import {
  createUserSession,
  deleteAllUserSessions,
  deleteCachedUser,
  deleteUserSession,
  getCachedUser,
  getOwnedSession,
  listUserSessions,
  resolveDeviceId,
  rotateSessionRefreshToken,
  revokeTokenFamily,
  setCachedUser,
  touchUserSession,
  userHasActiveSession,
} from "../utils/session";
import {
  deriveRotatedRefreshTokenId,
  hashTokenId,
  newTokenId,
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
} from "../utils/token";
import {
  PendingRegistrationUser,
  checkOtpAttemptLock,
  clearOtpAttempts,
  consumeActivationToken,
  createActivationToken,
  matchesActivationCode,
  normalizePhone,
  recordFailedOtpAttempt,
  sendRestrictedActivationOtp,
  verifyActivationToken,
} from "../utils/auth.helper";
import {
  checkResetRequestLimits,
  consumeResetToken,
  getResetTokenUserId,
  sendPasswordResetMail,
} from "../utils/passwordReset";
import { isExpoPushToken } from "../utils/push";

export { createActivationToken };

// register user
export const registrationUser = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { name, email, password } = req.body;

      const phone = normalizePhone(req.body.phone);
      if (!phone) {
        return next(
          new ErrorHandler("Please enter a valid 10-digit mobile number (98XXXXXXXX)", 400)
        );
      }

      // Check if email is valid using regex
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(email)) {
        return next(new ErrorHandler("Please enter a valid email address", 400));
      }

      // Block temporary/disposable email domains
      const blockedDomains = [
        "mailinator.com",
        "guerrillamail.com", 
        "10minutemail.com",
        "temp-mail.org",
        "tempmail.com",
        "throwawaymail.com",
        "maildrop.cc",
        "fakemailgenerator.com",
        "burnermail.io",
        "spamgourmet.com",
        "getnada.com",
        "sharklasers.com",
        "spam4.me",
        "dispostable.com",
        "tempinbox.com",
        "mohmal.com",
        "tempmail.net",
        "tempmailaddress.com",
        "mytemp.email"
      ];

      const emailDomain = email.split('@')[1].toLowerCase();
      
      // Check if domain or part of domain matches blocked list
      const isDomainBlocked = blockedDomains.some(blocked => 
        emailDomain === blocked || emailDomain.includes(blocked.replace('.com',''))
      );

      if (isDomainBlocked) {
        return next(new ErrorHandler("Please use a valid permanent email address. Temporary/disposable emails are not allowed.", 400));
      }

      const isEmailExist = await userModel.findOne({ email });
      if (isEmailExist) {
        return next(new ErrorHandler("Email already exists", 400));
      }

      const user: PendingRegistrationUser = {
        name,
        email,
        phone,
        password,
      };

      try {
        const activationToken = await sendRestrictedActivationOtp(user);

        res.status(201).json({
          success: true,
          message: `Please check your email: ${user.email} to activate your account!`,
          activationToken,
        });
      } catch (error: any) {
        if (error instanceof ErrorHandler) return next(error);
        return next(new ErrorHandler(error.message, 400));
      }
    } catch (error: any) {
      if (error instanceof ErrorHandler) return next(error);
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// activate user
interface IActivationRequest {
  activation_token: string;
  activation_code: string;
}

export const activateUser = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { activation_token, activation_code } =
        req.body as IActivationRequest;

      const pending = await verifyActivationToken(activation_token);

      await checkOtpAttemptLock(pending.user.email);

      if (!matchesActivationCode(pending, String(activation_code ?? ""))) {
        await recordFailedOtpAttempt(pending.user.email);
      }

      const { name, email, phone, password } = await consumeActivationToken(
        activation_token
      );

      const existUser = await userModel.findOne({ email });

      if (existUser) {
        return next(new ErrorHandler("Email already exist", 400));
      }
      const user = await userModel.create({
        name,
        email,
        phone: phone || "",
        password,
      });

      await clearOtpAttempts(email);

      res.status(201).json({
        success: true,
      });
    } catch (error: any) {
      if (error instanceof ErrorHandler) return next(error);
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// resend the registration OTP without changing the pending user data
export const resendActivationOtp = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { activation_token } = req.body as {
        activation_token?: string;
      };

      if (!activation_token) {
        return next(new ErrorHandler("Activation token is required", 400));
      }

      // An expired token may be refreshed, but its signature must still be valid.
      const pendingUser = await verifyActivationToken(activation_token, true);

      const { user } = pendingUser;
      const existUser = await userModel.findOne({ email: user.email });
      if (existUser) {
        return next(new ErrorHandler("Email already exist", 400));
      }

      const activationToken = await sendRestrictedActivationOtp(user);

      res.status(200).json({
        success: true,
        message: `A new activation code was sent to ${user.email}.`,
        activationToken,
      });
    } catch (error: any) {
      if (error instanceof ErrorHandler) return next(error);
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// Login user — verify credentials and start a session directly (no OTP)
interface ILoginRequest {
  email: string;
  password: string;
}

const includeRefreshTokenInResponse = (req: Request): boolean =>
  !req.get("origin") && !req.get("referer");

export const loginUser = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, password } = req.body as ILoginRequest;

      if (!email || !password) {
        return next(new ErrorHandler("Please enter email and password", 400));
      }

      const user = await userModel.findOne({ email }).select("+password");

      if (!user) {
        return next(new ErrorHandler("Invalid email or password", 400));
      }

      const isPasswordMatch = await user.comparePassword(password);
      if (!isPasswordMatch) {
        return next(new ErrorHandler("Invalid email or password", 400));
      }

      // one active session per account
      const deviceId = resolveDeviceId(req, res);
      const alreadyActive = await userHasActiveSession(
        user._id.toString(),
        deviceId
      );
      if (alreadyActive) {
        return next(
          new ErrorHandler(
            "This account is already logged in on another device. Please log out from that device first, or ask the admin to log you out.",
            409
          )
        );
      }

      const sessionId = randomUUID();

      await createUserSession(
        user._id.toString(),
        sessionId,
        deviceId,
        getVerifiedClientIp(req),
        req.headers["user-agent"] || ""
      );

      await sendToken(
        user,
        200,
        res,
        sessionId,
        sessionId,
        includeRefreshTokenInResponse(req)
      );
    } catch (error: any) {
      return next(new ErrorHandler("Login service temporarily unavailable. Please try again.", 503));
    }
  }
);

const requestToken = (
  req: Request,
  kind: "access" | "refresh"
): string | undefined => {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.split(" ")[1]
      : undefined;
  return (
    bearerToken ||
    (req.cookies?.[kind === "access" ? "access_token" : "refresh_token"] as
      | string
      | undefined)
  );
};

const requestDeviceId = (req: Request): string => {
  const headerDeviceId = req.headers["x-device-id"];
  if (typeof headerDeviceId === "string" && headerDeviceId.trim()) {
    return headerDeviceId.trim();
  }
  const cookieDeviceId = req.cookies?.device_id;
  return typeof cookieDeviceId === "string" ? cookieDeviceId : "";
};

const rejectReusedRefresh = async (
  userId: string,
  family: string,
  sessionId?: string
) => {
  if (sessionId) await deleteUserSession(userId, sessionId);
  await revokeTokenFamily(userId, family);
};

const rotateRefreshSession = async (req: Request, res: Response) => {
  const refreshToken = requestToken(req, "refresh");
  if (!refreshToken) {
    throw new ErrorHandler("Please login to access this resource", 401);
  }

  const decoded = verifyRefreshToken(refreshToken);
  if (!decoded?.id || !decoded?.sessionId) {
    throw new ErrorHandler("Please login to access this resource", 401);
  }

  const userId = String(decoded.id);
  const sessionId = String(decoded.sessionId);
  const session = await getOwnedSession(userId, sessionId);
  if (!session) {
    throw new ErrorHandler(
      "Your session has expired or you have been logged out.",
      401
    );
  }

  const family = String(
    decoded.family || session.tokenFamily || sessionId
  );
  const currentRefreshJtiHash = session.refreshJtiHash;
  if (
    !decoded.jti ||
    !currentRefreshJtiHash ||
    session.tokenFamily !== family
  ) {
    await rejectReusedRefresh(userId, family, sessionId);
    clearAuthCookies(res);
    throw new ErrorHandler(
      "Refresh token reuse detected. Please login again.",
      401
    );
  }

  const user = await getCachedUser(userId);
  if (!user) {
    throw new ErrorHandler("Please login to access this resource", 401);
  }

  const nextJti = deriveRotatedRefreshTokenId(
    userId,
    sessionId,
    family,
    decoded.jti
  );
  const rotated = await rotateSessionRefreshToken(
    userId,
    sessionId,
    family,
    hashTokenId(decoded.jti),
    nextJti,
    requestDeviceId(req)
  );
  if (rotated === "reuse") {
    await rejectReusedRefresh(userId, family);
    clearAuthCookies(res);
    throw new ErrorHandler("Refresh token reuse detected. Please login again.", 401);
  }
  if (rotated === null) {
    clearAuthCookies(res);
    throw new ErrorHandler(
      "Your session has expired or you have been logged out.",
      401
    );
  }

  const accessToken = signAccessToken(userId, sessionId, family);
  const newRefreshToken = signRefreshToken(userId, sessionId, family, nextJti);

  await touchUserSession(userId, sessionId);
  await setCachedUser(userId, user);

  res.cookie("access_token", accessToken, accessTokenOptions);
  res.cookie("refresh_token", newRefreshToken, refreshTokenOptions);

  return { user, accessToken, refreshToken: newRefreshToken, sessionId };
};

export const refreshTokenUser = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rotated = await rotateRefreshSession(req, res);
      res.status(200).json({
        success: true,
        user: rotated.user,
        accessToken: rotated.accessToken,
        ...(includeRefreshTokenInResponse(req)
          ? { refreshToken: rotated.refreshToken }
          : {}),
      });
    } catch (error: any) {
      const errorName = String(error?.name ?? "");
      const status =
        error instanceof ErrorHandler
          ? Number(error.statusCode)
          : ["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(
                errorName
              )
            ? 401
            : 503;
      if (status === 401) clearAuthCookies(res);
      if (status === 503) console.error("Refresh service error:", error?.message);
      return next(
        new ErrorHandler(
          status === 401
            ? error?.message || "Please login to access this resource"
            : "Session service unavailable, please try again",
          status
        )
      );
    }
  }
);

const readSessionFromRequest = async (
  req: Request
): Promise<{ userId: string; sessionId: string; family: string } | null> => {
  const candidates = [
    { token: requestToken(req, "access"), verify: verifyAccessToken },
    { token: requestToken(req, "refresh"), verify: verifyRefreshToken },
  ];

  for (const candidate of candidates) {
    if (!candidate.token) continue;
    let decoded: ReturnType<typeof verifyAccessToken>;
    try {
      decoded = candidate.verify(candidate.token);
    } catch {
      continue;
    }
    if (!decoded?.id || !decoded?.sessionId) continue;
    const userId = String(decoded.id);
    const sessionId = String(decoded.sessionId);
    const session = await getOwnedSession(userId, sessionId);
    if (!session) continue;
    return {
      userId,
      sessionId,
      family: String(session.tokenFamily || decoded.family || sessionId),
    };
  }
  return null;
};

export const logoutUser = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    clearAuthCookies(res);
    try {
      const session = await readSessionFromRequest(req);
      if (session) {
        await revokeTokenFamily(session.userId, session.family);
        await deleteUserSession(session.userId, session.sessionId);
        await deleteCachedUser(session.userId);
      }
      res.status(200).json({
        success: true,
        message: "Logged out successfully",
      });
    } catch (error: any) {
      console.error("Logout error:", error?.message);
      return next(new ErrorHandler("Unable to revoke session", 503));
    }
  }
);

export const updateAccessToken = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const rotated = await rotateRefreshSession(req, res);
      req.user = rotated.user;
      req.sessionId = rotated.sessionId;
      return next();
    } catch (error: any) {
      const errorName = String(error?.name ?? "");
      const status =
        error instanceof ErrorHandler
          ? Number(error.statusCode)
          : ["JsonWebTokenError", "TokenExpiredError", "NotBeforeError"].includes(
                errorName
              )
            ? 401
            : 503;
      if (status === 401) clearAuthCookies(res);
      if (status === 503) console.error("Token refresh service error:", error?.message);
      return next(
        new ErrorHandler(
          status === 401
            ? "Please login to access this resource"
            : "Session service unavailable, please try again",
          status
        )
      );
    }
  }
);

// get user info
export const getUserInfo = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?._id;
      await getUserById(userId, res);
    } catch (error: any) {
      return next(new ErrorHandler("Profile service temporarily unavailable. Please try again.", 503));
    }
  }
);

// update user info
interface IUpdateUserInfo {
  name?: string;
  email?: string;
  examType?: string;
  targetYear?: string;
}

export const updateUserInfo = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { name, examType, targetYear } = req.body as IUpdateUserInfo;

      const userId = req.user?._id;
      const user = await userModel.findById(userId);

      if (name && user) {
        user.name = name;
      }

      if (typeof examType === "string" && user) {
        user.examType = examType;
      }

      if (typeof targetYear === "string" && user) {
        user.targetYear = targetYear;
      }

      if (!user) {
        return next(new ErrorHandler("User not found", 404));
      }

      await user?.save();

      await setCachedUser(String(userId), user);

      res.status(201).json({
        success: true,
        user,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

export const getPlaybackPreferences = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const user = await userModel.findById(req.user?._id);
    if (!user) return next(new ErrorHandler("User not found", 404));

    res.status(200).json({
      success: true,
      configured: Boolean(user.playbackPreferences),
      playbackPreferences: {
        playbackRate:
          user.playbackPreferences?.playbackRate ??
          DEFAULT_PLAYBACK_PREFERENCES.playbackRate,
        preferredQuality:
          user.playbackPreferences?.preferredQuality ??
          DEFAULT_PLAYBACK_PREFERENCES.preferredQuality,
        syncAcrossDevices:
          user.playbackPreferences?.syncAcrossDevices ??
          DEFAULT_PLAYBACK_PREFERENCES.syncAcrossDevices,
      },
    });
  }
);

export const updatePlaybackPreferences = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    const body = req.body as Partial<PlaybackPreferences>;
    const keys = Object.keys(body ?? {});
    const allowedKeys = ["playbackRate", "preferredQuality", "syncAcrossDevices"];

    if (
      keys.length === 0 ||
      keys.some((key) => !allowedKeys.includes(key)) ||
      (body.playbackRate !== undefined &&
        !PLAYBACK_RATES.includes(body.playbackRate as (typeof PLAYBACK_RATES)[number])) ||
      (body.preferredQuality !== undefined &&
        !PLAYBACK_QUALITIES.includes(
          body.preferredQuality as (typeof PLAYBACK_QUALITIES)[number]
        )) ||
      (body.syncAcrossDevices !== undefined &&
        typeof body.syncAcrossDevices !== "boolean")
    ) {
      return next(new ErrorHandler("Invalid playback preferences", 400));
    }

    const user = await userModel.findById(req.user?._id);
    if (!user) return next(new ErrorHandler("User not found", 404));

    user.playbackPreferences = {
      playbackRate:
        user.playbackPreferences?.playbackRate ??
        DEFAULT_PLAYBACK_PREFERENCES.playbackRate,
      preferredQuality:
        user.playbackPreferences?.preferredQuality ??
        DEFAULT_PLAYBACK_PREFERENCES.preferredQuality,
      syncAcrossDevices:
        user.playbackPreferences?.syncAcrossDevices ??
        DEFAULT_PLAYBACK_PREFERENCES.syncAcrossDevices,
      ...body,
    };
    await user.save();
    await setCachedUser(String(user._id), user);

    res.status(200).json({
      success: true,
      configured: true,
      playbackPreferences: user.playbackPreferences,
    });
  }
);

// update user password
interface IUpdatePassword {
  oldPassword: string;
  newPassword: string;
}

export const updatePassword = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { oldPassword, newPassword } = req.body as IUpdatePassword;

      if (!oldPassword || !newPassword) {
        return next(new ErrorHandler("Please enter old and new password", 400));
      }

      const user = await userModel.findById(req.user?._id).select("+password");

      if (user?.password === undefined) {
        return next(new ErrorHandler("Invalid user", 400));
      }

      const isPasswordMatch = await user?.comparePassword(oldPassword);

      if (!isPasswordMatch) {
        return next(new ErrorHandler("Invalid old password", 400));
      }

      user.password = newPassword;

      await user.save();

      // never echo the password hash back to the client
      user.password = <any>undefined;

      await setCachedUser(String(req.user?._id), user);

      res.status(201).json({
        success: true,
        user,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// register this device's Expo push token for phone notifications
export const registerPushToken = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { token } = req.body as { token?: string };
      if (!isExpoPushToken(token)) {
        return next(new ErrorHandler("Invalid push token", 400));
      }

      // a device belongs to whoever signed in on it last
      await userModel.updateMany(
        { pushTokens: token, _id: { $ne: req.user?._id } },
        { $pull: { pushTokens: token } }
      );
      await userModel.updateOne(
        { _id: req.user?._id },
        { $addToSet: { pushTokens: token } }
      );

      res.status(200).json({ success: true });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// stop sending phone notifications to this device (on logout)
export const removePushToken = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { token } = req.body as { token?: string };
      if (token) {
        await userModel.updateOne(
          { _id: req.user?._id },
          { $pull: { pushTokens: token } }
        );
      }
      res.status(200).json({ success: true });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// forgot password — emails a one-time reset link
export const forgotPassword = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, platform } = req.body as {
        email?: string;
        platform?: string;
      };

      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return next(new ErrorHandler("Please enter a valid email address", 400));
      }

      await checkResetRequestLimits(email);

      // emails are stored as typed at sign-up, so match case-insensitively
      const escaped = email.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const user = await userModel.findOne({
        email: { $regex: `^${escaped}$`, $options: "i" },
      });
      if (user) {
        await sendPasswordResetMail(user, platform === "app");
      }

      // same response whether or not the account exists
      res.status(200).json({
        success: true,
        message:
          "If an account exists for this email, a password reset link has been sent.",
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, error.statusCode || 400));
    }
  }
);

// reset password using the emailed token
export const resetPassword = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { token, password } = req.body as {
        token?: string;
        password?: string;
      };

      if (!token || !password) {
        return next(new ErrorHandler("Token and new password are required", 400));
      }
      if (password.length < 6) {
        return next(
          new ErrorHandler("Password must be at least 6 characters", 400)
        );
      }

      const userId = await getResetTokenUserId(token);
      if (!userId) {
        return next(
          new ErrorHandler(
            "This reset link is invalid or has expired. Please request a new one.",
            400
          )
        );
      }

      const user = await userModel.findById(userId).select("+password");
      if (!user) {
        await consumeResetToken(token, userId);
        return next(new ErrorHandler("User not found", 404));
      }

      user.password = password;
      await user.save();
      await consumeResetToken(token, userId);

      // sign out every device and drop the cached user
      await deleteAllUserSessions(userId);
      await deleteCachedUser(String(userId));

      res.status(200).json({
        success: true,
        message: "Password reset successfully. Please log in with your new password.",
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

interface IUpdateProfilePicture {
  avatar: string;
}

// update profile picture
export const updateProfilePicture = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { avatar } = req.body as IUpdateProfilePicture;

      const userId = req.user?._id;

      const user = await userModel.findById(userId).select("+password");

      if (avatar && user) {
        // if user have one avatar then call this if
        if (user?.avatar?.public_id) {
          // first delete the old image
          await deleteMedia(user?.avatar?.public_id);

          const myCloud = await uploadMedia(avatar, { folder: "avatars" });
          user.avatar = {
            public_id: myCloud.public_id,
            url: myCloud.secure_url,
          };
        } else {
          const myCloud = await uploadMedia(avatar, { folder: "avatars" });
          user.avatar = {
            public_id: myCloud.public_id,
            url: myCloud.secure_url,
          };
        }
      }

      await user?.save();

      // never echo the password hash back to the client
      if (user) {
        user.password = <any>undefined;
      }

      await setCachedUser(String(userId), user);

      res.status(200).json({
        success: true,
        user,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// get all users --- only for admin
export const getAllUsers = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      getAllUsersService(res);
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// update user role --- only for admin
export const updateUserRole = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { email, role } = req.body;
      const isUserExist = await userModel.findOne({ email });
      if (isUserExist) {
        const id = isUserExist._id;
        await updateUserRoleService(res,id, role);
      } else {
        res.status(400).json({
          success: false,
          message: "User not found",
        });
      }
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// Delete user --- only for admin
export const deleteUser = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const user = await userModel.findById(id);

      if (!user) {
        return next(new ErrorHandler("User not found", 404));
      }

      await user.deleteOne({ id });

      await redis.del(id);
      await deleteAllUserSessions(id);

      res.status(200).json({
        success: true,
        message: "User deleted successfully",
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// Delete own account --- self-serve, for the logged-in user
export const deleteMyAccount = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?._id;

      if (!userId) {
        return next(new ErrorHandler("User not found", 404));
      }

      const user = await userModel.findById(userId);

      if (!user) {
        return next(new ErrorHandler("User not found", 404));
      }

      // Delete user-generated study/activity data
      await Promise.all([
        AttemptModel.deleteMany({ userId }),
        CourseProgressModel.deleteMany({ userId }),
        StudyActivityModel.deleteMany({ userId }),
        StudySessionModel.deleteMany({ userId }),
        NotificationModel.deleteMany({ userId }),
        SubscriptionModel.deleteMany({ userId }),
      ]);

      // Delete chat data (conversations the user is part of, plus their messages)
      const conversations = await ConversationModel.find({
        participants: userId,
      });
      const conversationIds = conversations.map((c) => c._id);
      await MessageModel.deleteMany({
        $or: [{ sender: userId }, { conversationId: { $in: conversationIds } }],
      });
      await ConversationModel.deleteMany({ _id: { $in: conversationIds } });

      // Delete avatar from cloud storage if present
      if (user.avatar?.public_id) {
        try {
          await deleteMedia(user.avatar.public_id);
        } catch (error) {
          // Ignore media cleanup failures; profile data is still removed
        }
      }

      // Remove the user record and their server-side session
      await user.deleteOne();

      await deleteCachedUser(String(userId));
      await redis.del(`user:${userId}`);
      await deleteAllUserSessions(userId);

      res.status(200).json({
        success: true,
        message: "Your account has been deleted successfully.",
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// --- admin: a student's login sessions ---------------------------------------
// Login allows one active session per account. When a student is stuck
// ("already logged in on another device") the admin can end that session.
export const getUserSessionsAdmin = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await userModel.findById(req.params.id).select("name email");
      if (!user) return next(new ErrorHandler("User not found", 404));
      const sessions = await listUserSessions(String(user._id));
      res.status(200).json({
        success: true,
        user: { _id: user._id, name: user.name, email: user.email },
        sessions: sessions.map((s) => ({
          sessionId: s.sessionId,
          deviceId: s.deviceId,
          ipAddress: s.ipAddress,
          userAgent: s.userAgent,
          createdAt: s.createdAt,
          lastActiveAt: s.lastActiveAt,
        })),
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// DELETE /admin/users/:id/sessions            → log out every device
// DELETE /admin/users/:id/sessions/:sessionId → log out one device
export const removeUserSessionsAdmin = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = await userModel.findById(req.params.id).select("_id");
      if (!user) return next(new ErrorHandler("User not found", 404));
      const userId = String(user._id);
      if (req.params.sessionId) {
        await deleteUserSession(userId, req.params.sessionId);
      } else {
        await deleteAllUserSessions(userId);
      }
      res.status(200).json({
        success: true,
        message: req.params.sessionId
          ? "Session removed. That device is logged out."
          : "All sessions removed. The user can log in again.",
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
