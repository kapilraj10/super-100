import mongoose from "mongoose";

export interface ILiveClass extends mongoose.Document {
  title: string;
  description?: string;
  courseId?: string;
  scheduledAt: Date;
  durationMinutes: number;
  jitsiRoom?: string;
  joinUrl?: string;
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
    durationMinutes: { type: Number, required: true, default: 60, min: 5 },
    jitsiRoom: { type: String },
    joinUrl: { type: String },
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
