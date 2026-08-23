import mongoose, { Document, Model, Schema } from "mongoose";

export interface IPlan extends Document {
  name: string;
  description: string;
  price: number;
  durationDays: number;
  features: string[];
  isActive: boolean;
  sortOrder: number;
}

const planSchema = new Schema<IPlan>(
  {
    name: {
      type: String,
      required: [true, "Please enter plan name"],
      unique: true,
    },
    description: {
      type: String,
      default: "",
    },
    price: {
      type: Number,
      required: [true, "Please enter plan price"],
      min: 0,
    },
    durationDays: {
      type: Number,
      required: [true, "Please enter plan duration in days"],
      min: 1,
    },
    features: {
      type: [String],
      default: [],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

const PlanModel: Model<IPlan> = mongoose.model("Plan", planSchema);

export default PlanModel;
