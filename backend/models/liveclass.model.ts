import mongoose from "mongoose";

// a scheduled Zoom meeting ("live class"). title/scheduledAt/durationMinutes
// are the meeting's topic/start time/duration. the Zoom start_url is never
// stored — the host starts through the Meeting SDK with a fresh ZAK instead.
export interface ILiveClass extends mongoose.Document {
  title: string;
  description?: string;
  courseId?: string;
  // who sees it: "free" = every student, "courses" = owners of courseIds
  audience: "free" | "courses";
  courseIds: string[];
  // subject-tagged classes are managed by that subject's admins; their
  // audience is every batch that includes the subject
  subjectId?: string;
  chapterId?: string;
  scheduledAt: Date;
  durationMinutes: number;
  zoomMeetingId?: string;
  zoomPassword?: string;
  status: "scheduled" | "live" | "completed" | "cancelled";
  createdBy: string;
  reminderSentAt?: Date;
  startedNotifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const liveClassSchema = new mongoose.Schema<ILiveClass>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String },
    courseId: { type: String },
    audience: { type: String, enum: ["free", "courses"], default: "free" },
    courseIds: { type: [String], default: [], index: true },
    subjectId: { type: String, index: true },
    chapterId: { type: String },
    scheduledAt: { type: Date, required: true },
    durationMinutes: { type: Number, required: true, default: 40, min: 5 },
    zoomMeetingId: { type: String, index: true },
    // select:false — only the join endpoint reads it explicitly
    zoomPassword: { type: String, select: false },
    status: {
      type: String,
      enum: ["scheduled", "live", "completed", "cancelled"],
      default: "scheduled",
    },
    createdBy: { type: String, required: true },
    // set once the "starting soon" / "started" notifications have gone out
    reminderSentAt: { type: Date, default: null },
    startedNotifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const LiveClassModel = mongoose.model<ILiveClass>(
  "LiveClass",
  liveClassSchema
);
export default LiveClassModel;
