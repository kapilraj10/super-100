import mongoose, { Document, Model, Schema } from "mongoose";

// a mock test the student took outside the app (e.g. a CEE model exam) and
// logged by hand: when it was and how many marks they got
export interface IMockTest extends Document {
  userId: string;
  title: string;
  date: string; // "YYYY-MM-DD"
  marks: number;
  totalMarks: number;
}

const mockTestSchema = new Schema<IMockTest>(
  {
    userId: { type: String, required: true, index: true },
    title: { type: String, default: "", trim: true, maxlength: 80 },
    date: { type: String, required: true },
    marks: { type: Number, required: true, min: 0 },
    totalMarks: { type: Number, required: true, min: 1 },
  },
  { timestamps: true }
);

mockTestSchema.index({ userId: 1, date: -1 });

const MockTestModel: Model<IMockTest> = mongoose.model("MockTest", mockTestSchema);

export default MockTestModel;
