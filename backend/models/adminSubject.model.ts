import mongoose, { Document, Model, Schema } from "mongoose";

// which subjects a SUBJECT_ADMIN (teacher) may manage. Read from the DB on
// every guarded request (never cached) so removals apply immediately.
export interface IAdminSubject extends Document {
  userId: string;
  subjectId: mongoose.Types.ObjectId;
  assignedBy?: string;
}

const adminSubjectSchema = new Schema<IAdminSubject>(
  {
    userId: { type: String, required: true, index: true },
    subjectId: { type: Schema.Types.ObjectId, ref: "Subject", required: true, index: true },
    assignedBy: { type: String },
  },
  { timestamps: true }
);

adminSubjectSchema.index({ userId: 1, subjectId: 1 }, { unique: true });

const AdminSubjectModel: Model<IAdminSubject> = mongoose.model(
  "AdminSubject",
  adminSubjectSchema
);
export default AdminSubjectModel;
