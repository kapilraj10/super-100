import SubscriptionModel from "../models/subscription.model";
import { ISubscription } from "../models/subscription.model";

// lazily expires stale active subscriptions
export const getActiveSubscription = async (
  userId: string
): Promise<ISubscription | null> => {
  const now = new Date();

  const stale = await SubscriptionModel.findOne({
    userId,
    status: "active",
    endDate: { $lte: now },
  });

  if (stale) {
    await SubscriptionModel.updateMany(
      { userId, status: "active", endDate: { $lte: now } },
      { $set: { status: "expired" } }
    );
  }

  return SubscriptionModel.findOne({ userId, status: "active" }).sort({
    createdAt: -1,
  });
};

export const hasActiveSubscription = async (
  userId: string
): Promise<boolean> => {
  const subscription = await getActiveSubscription(userId);
  return Boolean(subscription);
};

export const getLatestSubscription = async (
  userId: string
): Promise<ISubscription | null> => {
  return SubscriptionModel.findOne({ userId }).sort({ createdAt: -1 });
};
