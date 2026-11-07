import mongoose, { Document, Model, Schema } from "mongoose";

// a teachable subject (Physics, Biology...). Owns chapters → content and can
// be included in any number of batches (Course.subjects).
export interface ISubject extends Document {
  name: string;
  slug: string;
  description: string;
  thumbnail?: { public_id?: string; url?: string };
  order: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const subjectSchema = new Schema<ISubject>(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, trim: true, lowercase: true, unique: true },
    description: { type: String, default: "" },
    thumbnail: {
      public_id: { type: String },
      url: { type: String },
    },
    order: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const SubjectModel: Model<ISubject> = mongoose.model("Subject", subjectSchema);
export default SubjectModel;
