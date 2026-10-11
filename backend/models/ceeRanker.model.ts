import mongoose, { Document, Model, Schema } from "mongoose";

// past CEE (medical entrance) toppers, added by the admin
export interface ICeeRanker extends Document {
  name: string;
  rank: number;
  year: number;
  score?: number;
  college: string;
  district: string;
  message: string;
  photo?: { public_id: string; url: string };
  isPublished: boolean;
}

const ceeRankerSchema = new Schema<ICeeRanker>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    rank: { type: Number, required: true, min: 1 },
    year: { type: Number, required: true, index: true },
    score: { type: Number, min: 0 },
    college: { type: String, default: "", trim: true, maxlength: 120 },
    district: { type: String, default: "", trim: true, maxlength: 60 },
    message: { type: String, default: "", trim: true, maxlength: 300 },
    photo: { public_id: String, url: String },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const CeeRankerModel: Model<ICeeRanker> = mongoose.model("CeeRanker", ceeRankerSchema);

export default CeeRankerModel;
