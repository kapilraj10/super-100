import mongoose, { Document, Model, Schema } from "mongoose";

export type KhaltiPaymentIntentStatus =
  | "PENDING"
  | "COMPLETED"
  | "CONSUMED"
  | "FAILED"
  | "REFUNDED";

export interface IPaymentIntent extends Document {
  intentId: string;
  userId: string;
  kind: "COURSE" | "SUBSCRIPTION";
  courseId?: string;
  subject?: string;
  planId?: string;
  amount: number;
  currency: string;
  pidx?: string;
  transactionId?: string;
  status: KhaltiPaymentIntentStatus;
  paymentInfo?: object;
  lastReconciledAt?: Date;
  nextReconciliationAt?: Date;
  refundedAt?: Date;
  expiresAt: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentIntentSchema = new Schema<IPaymentIntent>(
  {
    intentId: { type: String, required: true, unique: true, index: true },
    userId: { type: String, required: true, index: true },
    kind: { type: String, enum: ["COURSE", "SUBSCRIPTION"], required: true },
    courseId: { type: String, index: true, sparse: true },
    subject: { type: String, default: "" },
    planId: { type: String, index: true, sparse: true },
    amount: { type: Number, required: true, min: 1 },
    currency: { type: String, default: "NPR" },
    pidx: { type: String, index: true, sparse: true, unique: true },
    transactionId: { type: String, index: true, sparse: true, unique: true },
    status: {
      type: String,
      enum: ["PENDING", "COMPLETED", "CONSUMED", "FAILED", "REFUNDED"],
      default: "PENDING",
      index: true,
    },
    paymentInfo: { type: Schema.Types.Mixed },
    lastReconciledAt: { type: Date },
    nextReconciliationAt: { type: Date, index: true },
    refundedAt: { type: Date },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true }
);

paymentIntentSchema.index({ userId: 1, kind: 1, courseId: 1, subject: 1 });
paymentIntentSchema.index({ userId: 1, kind: 1, planId: 1 });
paymentIntentSchema.index({ status: 1, nextReconciliationAt: 1 });

const PaymentIntentModel: Model<IPaymentIntent> = mongoose.model(
  "PaymentIntent",
  paymentIntentSchema
);

export default PaymentIntentModel;
