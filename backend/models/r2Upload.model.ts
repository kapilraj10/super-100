import mongoose, { Document, Model, Schema } from "mongoose";

export type R2UploadPurpose =
  | "course-video"
  | "subject-media"
  | "course-material";

export interface IR2Upload extends Document {
  ownerId: string;
  objectKey: string;
  uploadId: string;
  contentType: string;
  fileName: string;
  size: number;
  purpose: R2UploadPurpose;
  subjectId?: string;
  materialKind?: "slide" | "note";
  expiresAt: Date;
}

const r2UploadSchema = new Schema<IR2Upload>(
  {
    ownerId: { type: String, required: true, index: true },
    objectKey: { type: String, required: true, unique: true },
    uploadId: { type: String, required: true },
    contentType: { type: String, required: true },
    fileName: { type: String, required: true },
    size: { type: Number, required: true, min: 1 },
    purpose: {
      type: String,
      enum: ["course-video", "subject-media", "course-material"],
      required: true,
    },
    subjectId: { type: String, index: true },
    materialKind: { type: String, enum: ["slide", "note"] },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true }
);

const R2UploadModel: Model<IR2Upload> =
  mongoose.models.R2Upload ||
  mongoose.model<IR2Upload>("R2Upload", r2UploadSchema);

export default R2UploadModel;
