import { scheduleJob } from "../utils/cron";
import mongoose from "mongoose";
import LiveClassModel, { ILiveClass } from "../models/liveclass.model";
import NotificationModel from "../models/notification.Model";
import userModel from "../models/user.model";
import { sendPushToUsers } from "../utils/push";

// "starting soon" goes out this many minutes before the scheduled start
export const REMINDER_MINUTES = 10;
// don't announce "started" for classes whose start time is long gone
// (e.g. the server was down when it began)
const STARTED_NOTICE_GRACE_MS = 30 * 60 * 1000;

// every course a live class is restricted to. an empty list means it's free —
// every signed-in student can see and join it.
export const liveClassCourseIds = (lc: ILiveClass): string[] => {
  const ids = new Set((lc.courseIds ?? []).map(String));
  if (lc.courseId) ids.add(String(lc.courseId));
  return [...ids];
};

// students who may see the class: everyone for free classes, otherwise the
// owners of any of its courses
const audienceUserIds = async (lc: ILiveClass): Promise<string[]> => {
  const courseIds = liveClassCourseIds(lc);
  const filter: Record<string, unknown> = { role: { $ne: "admin" } };
  if (courseIds.length > 0) {
    const objectIds = courseIds
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));
    filter.$or = [
      { "courses.courseId": { $in: courseIds } },
      { "courses._id": { $in: objectIds } },
    ];
  }
  const users = await userModel.find(filter).select("_id").lean();
  return users.map((u) => String(u._id));
};

// in-app notification + phone push for everyone in the class's audience.
// best-effort: failures are logged, never thrown.
export const notifyLiveClassAudience = async (
  lc: ILiveClass,
  title: string,
  message: string
): Promise<void> => {
  try {
    const userIds = await audienceUserIds(lc);
    if (userIds.length === 0) return;
    // insertMany skips the model's per-save push hook; pushes go out in bulk below
    await NotificationModel.insertMany(
      userIds.map((userId) => ({ title, message, userId }))
    );
    await sendPushToUsers(userIds, title, message, {
      type: "liveclass",
      meetingId: String(lc._id),
    });
  } catch (error: any) {
    console.error("Live class notification failed:", error?.message ?? error);
  }
};

const minutesUntil = (lc: ILiveClass) =>
  Math.max(1, Math.round((new Date(lc.scheduledAt).getTime() - Date.now()) / 60000));

// claims the flag atomically so several server instances (or a cron tick
// racing the host pressing Start) never send the same notice twice
const claim = (id: unknown, field: "reminderSentAt" | "startedNotifiedAt") =>
  LiveClassModel.findOneAndUpdate(
    { _id: id, [field]: null },
    { $set: { [field]: new Date() } },
    { new: true }
  );

export const sendStartingSoonNotice = async (lc: ILiveClass) => {
  const claimed = await claim(lc._id, "reminderSentAt");
  if (!claimed) return;
  const minutes = minutesUntil(claimed);
  await notifyLiveClassAudience(
    claimed,
    "Live class starting soon",
    `"${claimed.title}" starts in ${minutes} minute${minutes === 1 ? "" : "s"}. Get ready to join!`
  );
};

export const sendStartedNotice = async (lc: ILiveClass) => {
  const claimed = await claim(lc._id, "startedNotifiedAt");
  if (!claimed) return;
  await notifyLiveClassAudience(
    claimed,
    "Live class has started",
    `"${claimed.title}" is live now. Tap to join the class.`
  );
};

// once a minute: "starting soon" reminders and "started" notices
scheduleJob("0 * * * * *", async () => {
  try {
    const now = Date.now();
    const [soon, started] = await Promise.all([
      LiveClassModel.find({
        status: "scheduled",
        reminderSentAt: null,
        scheduledAt: {
          $gt: new Date(now),
          $lte: new Date(now + REMINDER_MINUTES * 60 * 1000),
        },
      }),
      LiveClassModel.find({
        status: { $in: ["scheduled", "live"] },
        startedNotifiedAt: null,
        scheduledAt: {
          $lte: new Date(now),
          $gte: new Date(now - STARTED_NOTICE_GRACE_MS),
        },
      }),
    ]);
    for (const lc of soon) await sendStartingSoonNotice(lc);
    for (const lc of started) await sendStartedNotice(lc);
  } catch (error: any) {
    console.error("Live class reminder job failed:", error?.message ?? error);
  }
});
