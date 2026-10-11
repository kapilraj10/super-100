import mongoose, { Document, Model, Schema } from "mongoose";

// "class" = teachers' class timetable, "study" = suggested study routine
export type RoutineType = "class" | "study";

export interface IRoutineEntry {
  day: number; // 0 = Sunday … 6 = Saturday
  startTime: string; // "HH:MM" 24h
  endTime: string; // "HH:MM" 24h
  subject: string;
  teacher?: string;
  note?: string;
}

export interface IRoutine extends Document {
  type: RoutineType;
  title: string;
  description: string;
  // optional uploaded timetable (image or PDF)
  file?: { public_id: string; url: string; mimeType: string; name: string };
  entries: IRoutineEntry[];
  isPublished: boolean;
}

const entrySchema = new Schema<IRoutineEntry>(
  {
    day: { type: Number, required: true, min: 0, max: 6 },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    subject: { type: String, required: true, trim: true, maxlength: 80 },
    teacher: { type: String, default: "", trim: true, maxlength: 80 },
    note: { type: String, default: "", trim: true, maxlength: 200 },
  },
  { _id: false }
);

const routineSchema = new Schema<IRoutine>(
  {
    type: { type: String, enum: ["class", "study"], required: true, index: true },
    title: { type: String, required: true, trim: true, maxlength: 100 },
    description: { type: String, default: "", trim: true, maxlength: 500 },
    file: {
      public_id: String,
      url: String,
      mimeType: String,
      name: String,
    },
    entries: { type: [entrySchema], default: [] },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const RoutineModel: Model<IRoutine> = mongoose.model("Routine", routineSchema);

export default RoutineModel;
