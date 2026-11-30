import mongoose, { Document, Model, Schema } from "mongoose";

export interface IIPBlock extends Document {
  cidr: string;
  ipVersion: "IPv4" | "IPv6";
  reason: string;
  createdBy: string;
  createdAt: Date;
  expiresAt?: Date;
  active: boolean;
}

const ipBlockSchema = new Schema<IIPBlock>(
  {
    cidr: { type: String, required: true },
    ipVersion: { type: String, enum: ["IPv4", "IPv6"], required: true },
    reason: { type: String, required: true, maxlength: 240 },
    createdBy: { type: String, required: true },
    createdAt: { type: Date, required: true, default: Date.now },
    expiresAt: { type: Date },
    active: { type: Boolean, required: true, default: true },
  },
  { versionKey: false }
);

ipBlockSchema.index(
  { cidr: 1 },
  { unique: true, partialFilterExpression: { active: true } }
);
ipBlockSchema.index({ active: 1, expiresAt: 1, createdAt: -1 });
ipBlockSchema.index({ createdBy: 1, createdAt: -1 });

const IPBlock: Model<IIPBlock> =
  mongoose.models.IPBlock || mongoose.model<IIPBlock>("IPBlock", ipBlockSchema);

export default IPBlock;
