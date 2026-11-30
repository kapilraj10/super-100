import mongoose, { Document, Model, Schema } from "mongoose";

const retentionDays = Number(process.env.IP_REPUTATION_RETENTION_DAYS ?? 90);
if (!Number.isSafeInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
  throw new Error("IP_REPUTATION_RETENTION_DAYS must be an integer from 1 to 3650");
}

interface IRiskReason {
  code: string;
  count: number;
  lastSeen: Date;
}

export interface IIPReputation extends Document {
  ip: string;
  riskScore: number;
  riskLevel: "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";
  reasons: IRiskReason[];
  firstSeen: Date;
  lastSeen: Date;
  totalRequests: number;
  failedRequests: number;
}

const reasonSchema = new Schema<IRiskReason>(
  {
    code: { type: String, required: true },
    count: { type: Number, required: true, default: 1 },
    lastSeen: { type: Date, required: true },
  },
  { _id: false }
);

const ipReputationSchema = new Schema<IIPReputation>(
  {
    ip: { type: String, required: true, unique: true },
    riskScore: { type: Number, required: true, default: 0, min: 0, max: 100 },
    riskLevel: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      required: true,
      default: "LOW",
    },
    reasons: { type: [reasonSchema], default: [] },
    firstSeen: { type: Date, required: true, default: Date.now },
    lastSeen: { type: Date, required: true, default: Date.now },
    totalRequests: { type: Number, required: true, default: 0 },
    failedRequests: { type: Number, required: true, default: 0 },
  },
  { versionKey: false }
);

ipReputationSchema.index({ lastSeen: 1 }, { expireAfterSeconds: retentionDays * 24 * 60 * 60 });
ipReputationSchema.index({ riskScore: -1, lastSeen: -1 });

const IPReputation: Model<IIPReputation> =
  mongoose.models.IPReputation ||
  mongoose.model<IIPReputation>("IPReputation", ipReputationSchema);

export default IPReputation;
