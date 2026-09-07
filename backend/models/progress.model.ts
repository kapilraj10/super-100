import mongoose, { Document, Model, Schema } from "mongoose";

export interface ILectureProgress {
  lectureId: string;
  completed: boolean;
  positionSeconds: number;
  watchedSeconds: number;
  updatedAt: Date;
}

export interface ICourseProgress extends Document {
  userId: string;
  courseId: string;
  lectures: ILectureProgress[];
}

const lectureProgressSchema = new Schema<ILectureProgress>(
  {
    lectureId: { type: String, required: true },
    completed: { type: Boolean, default: false },
    positionSeconds: { type: Number, default: 0 },
    watchedSeconds: { type: Number, default: 0 },
    updatedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const courseProgressSchema = new Schema<ICourseProgress>(
  {
    userId: { type: String, required: true, index: true },
    courseId: { type: String, required: true, index: true },
    lectures: { type: [lectureProgressSchema], default: [] },
  },
  { timestamps: true }
);

// one progress document per user per course
courseProgressSchema.index({ userId: 1, courseId: 1 }, { unique: true });

const CourseProgressModel: Model<ICourseProgress> = mongoose.model(
  "CourseProgress",
  courseProgressSchema
);

export default CourseProgressModel;
