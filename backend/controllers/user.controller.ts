require("dotenv").config();
import { randomUUID } from "crypto";
import { Request, Response, NextFunction } from "express";
import userModel from "../models/user.model";
import ErrorHandler from "../utils/ErrorHandler";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import jwt, { JwtPayload, Secret } from "jsonwebtoken";
import {
  accessTokenOptions,
  refreshTokenOptions,
  sendToken,
} from "../utils/jwt";
import { redis } from "../utils/redis";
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
  AuthTokenPayload,
  createUserSession,
  deleteAllUserSessions,
  deleteUserSession,
  listUserSessions,
  resolveDeviceId,
  touchUserSession,
  userHasActiveSession,
  userSessionKey,
} from "../utils/session";
import {
  PendingRegistrationUser,
  checkOtpAttemptLock,
  clearOtpAttempts,
  createActivationToken,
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
        return next(new ErrorHandler(error.message, 400));
      }
    } catch (error: any) {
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

      const newUser = verifyActivationToken(activation_token);

      await checkOtpAttemptLock(newUser.user.email);

      if (newUser.activationCode !== activation_code) {
        await recordFailedOtpAttempt(newUser.user.email);
      }

      const { name, email, phone, password } = newUser.user;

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
      const pendingUser = verifyActivationToken(activation_token, true);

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
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// Login user — verify credentials and start a session directly (no OTP)
interface ILoginRequest {
  email: string;
  password: string;
}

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
        req.ip || "",
        req.headers["user-agent"] || ""
      );

      sendToken(user, 200, res, sessionId);
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// refresh access token — accepts Bearer refresh token or cookie
export const refreshTokenUser = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization;
      const bearerToken =
        authHeader && authHeader.startsWith("Bearer ")
          ? authHeader.split(" ")[1]
          : undefined;

      const refresh_token = bearerToken || req.cookies.refresh_token;

      if (!refresh_token) {
        return next(new ErrorHandler("Please login to access this resource", 401));
      }

      const decoded = jwt.verify(
        refresh_token,
        process.env.REFRESH_TOKEN as Secret
      ) as AuthTokenPayload;

      if (!decoded?.id || !decoded?.sessionId) {
        return next(new ErrorHandler("Please login to access this resource", 401));
      }

      // a revoked/expired session must not be able to obtain new tokens
      const session = await redis.get(
        userSessionKey(decoded.id, decoded.sessionId)
      );

      if (!session) {
        return next(
          new ErrorHandler("Your session has expired or you have been logged out.", 401)
        );
      }

      const userCache = await redis.get(decoded.id);
      if (!userCache) {
        return next(new ErrorHandler("Please login to access this resource", 401));
      }

      const user = JSON.parse(userCache);

      const accessToken = jwt.sign(
        { id: user._id, sessionId: decoded.sessionId },
        process.env.ACCESS_TOKEN as string,
        {
          expiresIn: "5m",
        }
      );

      const refreshToken = jwt.sign(
        { id: user._id, sessionId: decoded.sessionId },
        process.env.REFRESH_TOKEN as string,
        {
          expiresIn: "3d",
        }
      );

      res.cookie("access_token", accessToken, accessTokenOptions);
      res.cookie("refresh_token", refreshToken, refreshTokenOptions);

      await touchUserSession(user._id, decoded.sessionId);
      await redis.set(user._id, JSON.stringify(user), "EX", 604800); // 7days

      res.status(200).json({
        success: true,
        user,
        accessToken,
        refreshToken,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// best-effort user/session id from any token still present on the request,
// used when the access token has already expired so logout can still
// invalidate the server-side session.
const readSessionFromRequest = (
  req: Request
): { userId?: string; sessionId?: string } => {
  const authHeader = req.headers.authorization;
  const bearerToken =
    authHeader && authHeader.startsWith("Bearer ")
      ? authHeader.split(" ")[1]
      : undefined;
  const token =
    bearerToken || req.cookies?.access_token || req.cookies?.refresh_token;
  if (!token) return {};

  try {
    const decoded = jwt.decode(token) as JwtPayload | null;
    return {
      userId: (decoded?.id as string) || undefined,
      sessionId: (decoded?.sessionId as string) || undefined,
    };
  } catch {
    return {};
  }
};

// logout user — always succeeds client-side; never blocks on an
// expired/missing session so the frontend cannot get stuck in retry loops
export const logoutUser = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      res.cookie("access_token", "", { maxAge: 1 });
      res.cookie("refresh_token", "", { maxAge: 1 });

      // best-effort server-side session invalidation. recovers the user/session
      // ids from the token itself so logout still works even when the access
      // token has expired (optionalAuth would otherwise resolve an anonymous
      // request and skip session deletion, locking the user out)
      const tokenSession = readSessionFromRequest(req);
      const userId = (req.user?._id ?? tokenSession.userId) as
        | string
        | undefined;
      const sessionId = req.sessionId ?? tokenSession.sessionId;

      if (userId && sessionId) {
        try {
          await deleteUserSession(userId.toString(), sessionId);
        } catch (sessionError) {
          console.error("Logout session invalidation error:", sessionError);
        }
        await redis.del(userId.toString());
      }

      res.status(200).json({
        success: true,
        message: "Logged out successfully",
      });
    } catch (error: any) {
      console.error("Logout error:", error?.message);
      // still clear cookies and report success — session state is gone anyway
      res.cookie("access_token", "", { maxAge: 1 });
      res.cookie("refresh_token", "", { maxAge: 1 });
      res.status(200).json({
        success: true,
        message: "Logged out successfully",
      });
    }
  }
);

// update access token
export const updateAccessToken = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const refresh_token = req.cookies.refresh_token as string;

      if (!refresh_token) {
        return next(
          new ErrorHandler("Please login to access this resource", 401)
        );
      }

      let decoded: AuthTokenPayload;
      try {
        decoded = jwt.verify(
          refresh_token,
          process.env.REFRESH_TOKEN as string
        ) as AuthTokenPayload;
      } catch (verifyError: any) {
        // expired/invalid refresh token means the user must log in again
        return next(new ErrorHandler("Please login to access this resource", 401));
      }

      if (!decoded?.id || !decoded?.sessionId) {
        return next(new ErrorHandler("Please login to access this resource", 401));
      }

      // a revoked/expired session must not get fresh tokens
      const session = await redis.get(
        userSessionKey(decoded.id, decoded.sessionId)
      );

      if (!session) {
        return next(
          new ErrorHandler("Your session has expired or you have been logged out.", 401)
        );
      }

      const userCache = await redis.get(decoded.id as string);

      if (!userCache) {
        return next(new ErrorHandler("Please login to access this resource", 401));
      }

      const user = JSON.parse(userCache);

      const accessToken = jwt.sign(
        { id: user._id, sessionId: decoded.sessionId },
        process.env.ACCESS_TOKEN as string,
        {
          expiresIn: "5m",
        }
      );

      const refreshToken = jwt.sign(
        { id: user._id, sessionId: decoded.sessionId },
        process.env.REFRESH_TOKEN as string,
        {
          expiresIn: "3d",
        }
      );

      req.user = user;
      req.sessionId = decoded.sessionId;

      res.cookie("access_token", accessToken, accessTokenOptions);
      res.cookie("refresh_token", refreshToken, refreshTokenOptions);

      await touchUserSession(user._id, decoded.sessionId);
      await redis.set(user._id, JSON.stringify(user), "EX", 604800); // 7days

      return next();
    } catch (error: any) {
      console.error("Token refresh error:", error?.message);
      return next(new ErrorHandler("Please login to access this resource", 401));
    }
  }
);

// get user info
export const getUserInfo = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?._id;
      getUserById(userId, res);
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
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

      await redis.set(userId, JSON.stringify(user));

      res.status(201).json({
        success: true,
        user,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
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

      await redis.set(req.user?._id, JSON.stringify(user));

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
      await redis.del(userId);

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

      await redis.set(userId, JSON.stringify(user));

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
        updateUserRoleService(res,id, role);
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

      await redis.del(userId);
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
