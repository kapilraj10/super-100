import mongoose, { Document, Model, Schema } from "mongoose";

export interface IPaymentMethod extends Document {
  name: string;
  accountName?: string;
  accountNumber?: string;
  instructions?: string;
  qrImage: {
    public_id?: string;
    url?: string;
  };
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const paymentMethodSchema = new Schema<IPaymentMethod>(
  {
    name: { type: String, required: true, trim: true },
    accountName: { type: String, trim: true },
    accountNumber: { type: String, trim: true },
    instructions: { type: String },
    qrImage: {
      public_id: { type: String },
      url: { type: String },
    },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const PaymentMethodModel: Model<IPaymentMethod> = mongoose.model(
  "PaymentMethod",
  paymentMethodSchema
);
export default PaymentMethodModel;
