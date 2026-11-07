import mongoose, { Document, Model, Schema } from "mongoose";

export type ContentType = "video" | "pdf";

// one item inside a chapter: a lesson video or a PDF (notes/slides). Live
// classes are LiveClass documents tagged with subjectId/chapterId.
//
// Videos are mirrored into Course.courseData of every batch that includes the
// subject, under the SAME _id — that keeps lesson progress (keyed by lectureId)
// and older app builds working. PDFs mirror into Course.notes / Course.slides.
export interface IContent extends Document {
  subjectId: mongoose.Types.ObjectId;
  chapterId: mongoose.Types.ObjectId;
  type: ContentType;
  title: string;
  description: string;
  order: number;
  // video
  videoUrl?: string;
  videoPlayer?: string;
  videoLength?: number;
  videoThumbnail?: { public_id?: string; url?: string };
  videoPublicId?: string;
  links: { title: string; url: string }[];
  suggestion?: string;
  // pdf
  file?: { public_id?: string; url?: string };
  materialKind: "note" | "slide";
  isPreview: boolean;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

const contentSchema = new Schema<IContent>(
  {
    subjectId: { type: Schema.Types.ObjectId, ref: "Subject", required: true, index: true },
    chapterId: { type: Schema.Types.ObjectId, ref: "Chapter", required: true, index: true },
    type: { type: String, enum: ["video", "pdf"], required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    order: { type: Number, default: 0 },
    videoUrl: { type: String },
    videoPlayer: { type: String },
    videoLength: { type: Number, default: 0 },
    videoThumbnail: { public_id: String, url: String },
    videoPublicId: { type: String },
    links: [{ _id: false, title: String, url: String }],
    suggestion: { type: String },
    file: { public_id: String, url: String },
    materialKind: { type: String, enum: ["note", "slide"], default: "note" },
    // free sample lesson — visible without buying the batch
    isPreview: { type: Boolean, default: false },
    createdBy: { type: String },
  },
  { timestamps: true }
);

const ContentModel: Model<IContent> = mongoose.model("Content", contentSchema);
export default ContentModel;
