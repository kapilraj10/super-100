import { Response } from "express";
import { redis } from "../utils/redis";
import userModel from "../models/user.model";
import { setCachedUser } from "../utils/session";

// get user by id — serves from redis when possible, falls back to mongo
export const getUserById = async (id: string, res: Response) => {
  let userJson: string | null = null;

  try {
    userJson = await redis.get(id);
  } catch (error) {
    console.error("Redis error while fetching user:", error);
  }

  if (userJson) {
    const user = JSON.parse(userJson);
    res.status(200).json({
      success: true,
      user,
    });
    return;
  }

  const user = await userModel.findById(id);

  if (!user) {
    res.status(404).json({
      success: false,
      message: "User not found",
    });
    return;
  }

  // repopulate the cache for subsequent requests
  try {
    await redis.set(user._id as any, JSON.stringify(user), "EX", 604800); // 7 days
  } catch (error) {
    console.error("Redis error while caching user:", error);
  }

  res.status(200).json({
    success: true,
    user,
  });
};

// Get All users
export const getAllUsersService = async (res: Response) => {
  const users = await userModel.find().sort({ createdAt: -1 });

  res.status(200).json({
    success: true,
    users,
  });
};

// update user role
export const updateUserRoleService = async (res:Response,id: string,role:string) => {
  const user = await userModel.findByIdAndUpdate(id, { role }, { new: true });
  if (user) await setCachedUser(id, user);

  res.status(200).json({
    success: true,
    user,
  });
}
