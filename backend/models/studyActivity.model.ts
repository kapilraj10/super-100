import mongoose, { Document, Model, Schema } from "mongoose";

export interface IStudyActivity extends Document {
  userId: string;
  date: string; // "YYYY-MM-DD" (UTC)
  quizSeconds: number;
  videoSeconds: number;
  selfStudySeconds: number;
}

const studyActivitySchema = new Schema<IStudyActivity>({
  userId: {
    type: String,
    required: true,
    index: true,
  },
  date: {
    type: String,
    required: true,
  },
  quizSeconds: {
    type: Number,
    default: 0,
  },
  videoSeconds: {
    type: Number,
    default: 0,
  },
  // stopwatch ("learn with Super100") + manual ("learn without") sessions
  selfStudySeconds: {
    type: Number,
    default: 0,
  },
}, { timestamps: true });

studyActivitySchema.index({ userId: 1, date: 1 }, { unique: true });

const StudyActivityModel: Model<IStudyActivity> =
  mongoose.model("StudyActivity", studyActivitySchema);

export default StudyActivityModel;