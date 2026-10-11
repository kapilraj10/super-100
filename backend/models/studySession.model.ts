import mongoose, { Document, Model, Schema } from "mongoose";

// one self-study session: timed in the app ("app") or entered by hand
// for study done away from the app ("manual")
export interface IStudySession extends Document {
  userId: string;
  mode: "app" | "manual";
  subject: string;
  note: string;
  durationSeconds: number;
  date: string; // "YYYY-MM-DD" the study is counted on
  startedAt?: Date;
  endedAt?: Date;
}

const studySessionSchema = new Schema<IStudySession>(
  {
    userId: { type: String, required: true, index: true },
    mode: { type: String, enum: ["app", "manual"], required: true },
    subject: { type: String, default: "", trim: true, maxlength: 80 },
    note: { type: String, default: "", trim: true, maxlength: 300 },
    durationSeconds: { type: Number, required: true, min: 1 },
    date: { type: String, required: true },
    startedAt: { type: Date },
    endedAt: { type: Date },
  },
  { timestamps: true }
);

studySessionSchema.index({ userId: 1, createdAt: -1 });

const StudySessionModel: Model<IStudySession> = mongoose.model(
  "StudySession",
  studySessionSchema
);

export default StudySessionModel;
