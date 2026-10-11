require("dotenv").config();
import mongoose from "mongoose";
import LiveClassModel from "../models/liveclass.model";
import { assertZoomConfig, createMeeting } from "../services/zoom.service";

// Jitsi -> Zoom migration for the `liveclasses` collection.
//  - keeps every record (titles, schedules, course links, status)
//  - removes the Jitsi-only fields `jitsiRoom` and `joinUrl`
//  - with --create-zoom: creates a Zoom meeting for each upcoming, still
//    scheduled class so it stays joinable; past classes are left without one
//    (the join endpoint reports them clearly).
// safe to re-run.
//
//   npm run migrate:zoom                 # strip Jitsi fields only
//   npm run migrate:zoom -- --create-zoom
const migrate = async () => {
  const createZoom = process.argv.includes("--create-zoom");
  if (createZoom) assertZoomConfig();

  await mongoose.connect(process.env.DB_URL as string);
  console.log("Connected to database");

  const collection = LiveClassModel.collection;
  const legacyFilter = {
    $or: [{ jitsiRoom: { $exists: true } }, { joinUrl: { $exists: true } }],
  };

  const legacyCount = await collection.countDocuments(legacyFilter);
  console.log(`Live classes with Jitsi fields: ${legacyCount}`);

  if (createZoom) {
    const upcoming = await LiveClassModel.find({
      zoomMeetingId: { $exists: false },
      status: "scheduled",
      scheduledAt: { $gt: new Date() },
    });
    console.log(`Upcoming classes needing a Zoom meeting: ${upcoming.length}`);

    for (const lc of upcoming) {
      try {
        const zoom = await createMeeting({
          topic: lc.title,
          startTime: lc.scheduledAt,
          duration: lc.durationMinutes,
        });
        lc.zoomMeetingId = zoom.id;
        lc.zoomPassword = zoom.password;
        await lc.save();
        console.log(`  ✓ ${lc.title} -> Zoom ${zoom.id}`);
      } catch (error: any) {
        console.error(`  ✗ ${lc.title}: ${error?.message}`);
      }
    }
  }

  // raw collection update — the schema no longer knows these paths
  const result = await collection.updateMany(legacyFilter, {
    $unset: { jitsiRoom: "", joinUrl: "" },
  });
  console.log(`Removed Jitsi fields from ${result.modifiedCount} record(s)`);

  await mongoose.disconnect();
  console.log("Migration complete");
};

migrate().catch(async (err) => {
  console.error("Migration failed:", err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
