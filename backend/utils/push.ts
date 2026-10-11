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
