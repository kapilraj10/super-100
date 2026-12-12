import mongoose, { Document, Model, Schema } from "mongoose";

export interface IAttemptAnswer {
  questionIndex: number;
  selectedIndex: number | null;
}

export interface IAttempt extends Document {
  userId: string;
  quizId: string;
  status: "in-progress" | "completed" | "expired";
  activeSlot?: boolean;
  expiresAt?: Date;
  quizRevision?: string;
  answers: IAttemptAnswer[];
  score: number;
  totalMarks: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  timeTaken: number; // seconds
  startedAt: Date;
  submittedAt?: Date;
}

const attemptSchema = new Schema<IAttempt>(
  {
    userId: {
      type: String,
      required: [true, "userId is required"],
      index: true,
    },
    quizId: {
      type: String,
      required: [true, "quizId is required"],
      index: true,
    },
    status: {
      type: String,
      enum: ["in-progress", "completed", "expired"],
      default: "in-progress",
    },
    activeSlot: Boolean,
    expiresAt: Date,
    quizRevision: String,
    answers: [
      {
        questionIndex: { type: Number, required: true },
        selectedIndex: { type: Number, default: null },
      },
    ],
    score: { type: Number, default: 0 },
    totalMarks: { type: Number, default: 0 },
    percentage: { type: Number, default: 0 },
    correctCount: { type: Number, default: 0 },
    wrongCount: { type: Number, default: 0 },
    skippedCount: { type: Number, default: 0 },
    timeTaken: { type: Number, default: 0 },
    startedAt: { type: Date, default: Date.now },
    submittedAt: Date,
  },
  { timestamps: true }
);

attemptSchema.index({ userId: 1, quizId: 1, createdAt: -1 });
attemptSchema.index({ userId: 1, quizId: 1, status: 1, createdAt: -1 });
export const ACTIVE_ATTEMPT_INDEX = "one_active_quiz_attempt";
attemptSchema.index(
  { userId: 1, quizId: 1 },
  { name: ACTIVE_ATTEMPT_INDEX, unique: true, partialFilterExpression: { activeSlot: true } },
);

const AttemptModel: Model<IAttempt> = mongoose.model("Attempt", attemptSchema);

export default AttemptModel;
