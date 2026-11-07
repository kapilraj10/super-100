import mongoose, { Document, Model, Schema } from "mongoose";

// a chapter/topic of one subject. `unit` is an optional grouping label above
// the chapter (kept from the old subject → unit → chapter curriculum).
export interface IChapter extends Document {
  subjectId: mongoose.Types.ObjectId;
  title: string;
  unit: string;
  description: string;
  order: number;
  createdAt: Date;
  updatedAt: Date;
}

const chapterSchema = new Schema<IChapter>(
  {
    subjectId: { type: Schema.Types.ObjectId, ref: "Subject", required: true, index: true },
    title: { type: String, required: true, trim: true },
    unit: { type: String, default: "", trim: true },
    description: { type: String, default: "" },
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const ChapterModel: Model<IChapter> = mongoose.model("Chapter", chapterSchema);
export default ChapterModel;
