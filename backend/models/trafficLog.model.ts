import mongoose, { Document, Model, Schema } from "mongoose";

const retentionDays = Number(process.env.TRAFFIC_LOG_RETENTION_DAYS ?? 30);
if (!Number.isSafeInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
  throw new Error("TRAFFIC_LOG_RETENTION_DAYS must be an integer from 1 to 3650");
}

export interface ITrafficLog extends Document {
  ip: string;
  ipVersion: "IPv4" | "IPv6" | "Unknown";
  country: string;
  province: string;
  district: string;
  city: string;
  asn: string;
  cfRayId?: string;
  userId?: string;
  endpoint: string;
  method: string;
  statusCode: number;
  durationMs: number;
  blockId?: string;
  blockSource?: "application" | "cloudflare";
  createdAt: Date;
}

const trafficLogSchema = new Schema<ITrafficLog>(
  {
    ip: { type: String, required: true },
    ipVersion: {
      type: String,
      enum: ["IPv4", "IPv6", "Unknown"],
      required: true,
    },
    country: { type: String, default: "Unknown" },
    province: { type: String, default: "Unknown" },
    district: { type: String, default: "Unknown" },
    city: { type: String, default: "Unknown" },
    asn: { type: String, default: "Unknown" },
    cfRayId: { type: String, maxlength: 64 },
    userId: { type: String },
    endpoint: { type: String, required: true, maxlength: 180 },
    method: { type: String, required: true, maxlength: 10 },
    statusCode: { type: Number, required: true },
    durationMs: { type: Number, required: true, min: 0 },
    blockId: { type: String },
    blockSource: { type: String, enum: ["application", "cloudflare"] },
    createdAt: { type: Date, required: true, default: Date.now },
  },
  { versionKey: false }
);

trafficLogSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: retentionDays * 24 * 60 * 60 }
);
trafficLogSchema.index({ ip: 1, createdAt: -1 });
trafficLogSchema.index({ statusCode: 1, createdAt: -1 });
trafficLogSchema.index({ country: 1, createdAt: -1 });
trafficLogSchema.index({ userId: 1, createdAt: -1 });

const TrafficLog: Model<ITrafficLog> =
  mongoose.models.TrafficLog ||
  mongoose.model<ITrafficLog>("TrafficLog", trafficLogSchema);

export default TrafficLog;
