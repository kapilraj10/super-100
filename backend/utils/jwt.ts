require("dotenv").config();
import { Response } from "express";
import { IUser } from "../models/user.model";
import { setCachedUser, setSessionRefreshState } from "./session";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  REFRESH_TOKEN_TTL_SECONDS,
  newTokenId,
} from "./token";

interface ITokenOptions {
  expires: Date;
  maxAge: number;
  httpOnly: boolean;
  sameSite: "lax" | "strict" | "none" | undefined;
  secure?: boolean;
  path: string;
}

const isProduction = process.env.NODE_ENV === "production";

export const accessTokenOptions: ITokenOptions = {
  expires: new Date(Date.now() + ACCESS_TOKEN_TTL_SECONDS * 1000),
  maxAge: ACCESS_TOKEN_TTL_SECONDS * 1000,
  httpOnly: true,
  sameSite: isProduction ? "none" : "lax",
  secure: isProduction,
  path: "/",
};

export const refreshTokenOptions: ITokenOptions = {
  expires: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
  maxAge: REFRESH_TOKEN_TTL_SECONDS * 1000,
  httpOnly: true,
  sameSite: isProduction ? "none" : "lax",
  secure: isProduction,
  path: "/",
};

const clearCookieOptions = {
  httpOnly: true,
  sameSite: isProduction ? ("none" as const) : ("lax" as const),
  secure: isProduction,
  path: "/",
  maxAge: 0,
  expires: new Date(0),
};

export const clearAuthCookies = (res: Response): void => {
  res.cookie("access_token", "", clearCookieOptions);
  res.cookie("refresh_token", "", clearCookieOptions);
};

export const sendToken = async (
  user: IUser,
  statusCode: number,
  res: Response,
  sessionId: string,
  familyId: string = sessionId,
  includeRefreshToken = true
) => {
  const refreshJti = newTokenId();
  const accessToken = user.SignAccessToken(sessionId, familyId);
  const refreshToken = user.SignRefreshToken(sessionId, familyId, refreshJti);

  await setSessionRefreshState(String(user._id), sessionId, familyId, refreshJti);
  await setCachedUser(String(user._id), user);

  const userPayload = { ...(user.toJSON?.() ?? user) } as Record<string, any>;
  delete userPayload.password;

  res.cookie("access_token", accessToken, accessTokenOptions);
  res.cookie("refresh_token", refreshToken, refreshTokenOptions);

  res.status(statusCode).json({
    success: true,
    user: userPayload,
    accessToken,
    ...(includeRefreshToken ? { refreshToken } : {}),
  });
};
