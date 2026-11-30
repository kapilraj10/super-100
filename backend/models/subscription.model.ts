import mongoose, { Document, Model, Schema } from "mongoose";

export interface ISubscription extends Document {
  userId: string;
  planId: string;
  planName: string;
  price: number;
  status: "active" | "expired" | "cancelled";
  startDate: Date;
  endDate: Date;
  payment_info?: object;
  paymentIntentId?: string;
}

const subscriptionSchema = new Schema<ISubscription>(
  {
    userId: {
      type: String,
      required: [true, "userId is required"],
      index: true,
    },
    planId: {
      type: String,
      required: [true, "planId is required"],
    },
    planName: {
      type: String,
      required: true,
    },
    price: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ["active", "expired", "cancelled"],
      default: "active",
    },
    startDate: {
      type: Date,
      default: Date.now,
    },
    endDate: {
      type: Date,
      required: [true, "endDate is required"],
    },
    payment_info: {
      type: Schema.Types.Mixed,
    },
    paymentIntentId: {
      type: String,
      unique: true,
      sparse: true,
    },
  },
  { timestamps: true }
);

const SubscriptionModel: Model<ISubscription> = mongoose.model(
  "Subscription",
  subscriptionSchema
);

export default SubscriptionModel;
