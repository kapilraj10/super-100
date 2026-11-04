import mongoose, { Document, Model, Schema } from "mongoose";

export type PaymentStatus = "PENDING" | "APPROVED" | "REJECTED";
export type PaymentType = "COURSE" | "PLAN";

export interface IPayment extends Document {
  userId: string;
  type: PaymentType;
  courseId?: string;
  // subjects bought in this payment (empty = whole course). `subject` is the
  // older single-subject field and is still read for existing payments.
  subjects?: string[];
  subject?: string;
  planId?: string;
  methodId: string;
  amount: number;
  transactionCode: string;
  proof?: {
    public_id?: string;
    url?: string;
  };
  status: PaymentStatus;
  rejectionReason?: string;
  verifiedBy?: string;
  verifiedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const paymentSchema = new Schema<IPayment>(
  {
    userId: { type: String, required: true, index: true },
    // COURSE → unlocks one course; PLAN → activates a quiz subscription
    type: {
      type: String,
      enum: ["COURSE", "PLAN"],
      default: "COURSE",
      index: true,
    },
    courseId: { type: String, index: true, sparse: true },
    subjects: { type: [String], default: undefined },
    subject: { type: String, trim: true },
    planId: { type: String, index: true, sparse: true },
    methodId: { type: String, required: true },
    amount: { type: Number, required: true, min: 1 },
    transactionCode: {
      type: String,
      required: true,
      trim: true,
      unique: true, // prevents duplicate submissions of the same reference
    },
    proof: {
      public_id: { type: String },
      url: { type: String },
    },
    status: {
      type: String,
      enum: ["PENDING", "APPROVED", "REJECTED"],
      default: "PENDING",
      index: true,
    },
    rejectionReason: { type: String },
    verifiedBy: { type: String },
    verifiedAt: { type: Date },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

paymentSchema.pre("validate", function (next) {
  if (this.type === "COURSE" && !this.courseId) {
    return next(new Error("courseId is required for course payments"));
  }
  if (this.type === "PLAN" && !this.planId) {
    return next(new Error("planId is required for plan payments"));
  }
  next();
});

const PaymentModel: Model<IPayment> = mongoose.model("Payment", paymentSchema);
export default PaymentModel;
