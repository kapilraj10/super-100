import axios from "axios";
import userModel from "../models/user.model";

const EXPO_PUSH_URL = "https://exp.host/--/api/v2/push/send";
const EXPO_TOKEN_PATTERN = /^Expo(nent)?PushToken\[.+\]$/;

export const isExpoPushToken = (token: unknown): token is string =>
  typeof token === "string" && EXPO_TOKEN_PATTERN.test(token);

interface ExpoPushTicket {
  status: "ok" | "error";
  details?: { error?: string };
}

// Sends a phone notification (with sound) to every device the user is
// signed in on. Best-effort: failures are logged, never thrown.
export const sendPushToUser = async (
  userId: string,
  title: string,
  body: string,
  data: Record<string, unknown> = {}
): Promise<void> => {
  try {
    const user = await userModel.findById(userId).select("+pushTokens");
    const tokens = (user?.pushTokens ?? []).filter(isExpoPushToken);
    if (tokens.length === 0) return;

    const messages = tokens.map((to) => ({
      to,
      title,
      body,
      data,
      sound: "default",
      priority: "high",
      channelId: "default",
    }));

    const { data: response } = await axios.post(EXPO_PUSH_URL, messages, {
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      timeout: 10000,
    });

    // drop tokens for uninstalled apps so we stop sending to them
    const tickets: ExpoPushTicket[] = response?.data ?? [];
    const deadTokens = tokens.filter(
      (_, i) => tickets[i]?.details?.error === "DeviceNotRegistered"
    );
    if (deadTokens.length > 0) {
      await userModel.updateOne(
        { _id: userId },
        { $pull: { pushTokens: { $in: deadTokens } } }
      );
    }
  } catch (error: any) {
    console.error("Push notification failed:", error?.message ?? error);
  }
};

const EXPO_BATCH_SIZE = 100;

// Same as sendPushToUser, for many users at once (Expo takes 100 messages per
// request). Best-effort: failures are logged, never thrown.
export const sendPushToUsers = async (
  userIds: string[],
  title: string,
  body: string,
  data: Record<string, unknown> = {}
): Promise<void> => {
  try {
    if (userIds.length === 0) return;
    const users = await userModel
      .find({ _id: { $in: userIds } })
      .select("+pushTokens");
    const tokens = users.flatMap((u) => (u.pushTokens ?? []).filter(isExpoPushToken));

    const deadTokens: string[] = [];
    for (let i = 0; i < tokens.length; i += EXPO_BATCH_SIZE) {
      const batch = tokens.slice(i, i + EXPO_BATCH_SIZE);
      const messages = batch.map((to) => ({
        to,
        title,
        body,
        data,
        sound: "default",
        priority: "high",
        channelId: "default",
      }));
      try {
        const { data: response } = await axios.post(EXPO_PUSH_URL, messages, {
          headers: { "Content-Type": "application/json", Accept: "application/json" },
          timeout: 10000,
        });
        const tickets: ExpoPushTicket[] = response?.data ?? [];
        batch.forEach((token, j) => {
          if (tickets[j]?.details?.error === "DeviceNotRegistered") deadTokens.push(token);
        });
      } catch (error: any) {
        console.error("Push notification batch failed:", error?.message ?? error);
      }
    }

    if (deadTokens.length > 0) {
      await userModel.updateMany(
        { pushTokens: { $in: deadTokens } },
        { $pull: { pushTokens: { $in: deadTokens } } }
      );
    }
  } catch (error: any) {
    console.error("Push notification failed:", error?.message ?? error);
  }
};
