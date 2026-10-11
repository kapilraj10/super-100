import mongoose from "mongoose";

// a scheduled Zoom meeting ("live class"). title/scheduledAt/durationMinutes
// are the meeting's topic/start time/duration. the Zoom start_url is never
// stored — the host starts through the Meeting SDK with a fresh ZAK instead.
export interface ILiveClass extends mongoose.Document {
  title: string;
  description?: string;
  courseId?: string;
  scheduledAt: Date;
  durationMinutes: number;
  zoomMeetingId?: string;
  zoomPassword?: string;
  status: "scheduled" | "live" | "completed" | "cancelled";
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
}

const liveClassSchema = new mongoose.Schema<ILiveClass>(
  {
    title: { type: String, required: true, trim: true },
    description: { type: String },
    courseId: { type: String },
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
  },
  { timestamps: true }
);

const LiveClassModel = mongoose.model<ILiveClass>(
  "LiveClass",
  liveClassSchema
);
export default LiveClassModel;
