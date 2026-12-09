import mongoose, { Document, Model, Schema } from "mongoose";

const retentionDays = Number(process.env.TRAFFIC_LOG_RETENTION_DAYS ?? 90);
if (!Number.isSafeInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
  throw new Error("TRAFFIC_LOG_RETENTION_DAYS must be an integer from 1 to 3650");
}

export type TrafficEventType = "pageview" | "api";
export type TrafficDeviceType = "desktop" | "mobile" | "tablet" | "bot" | "unknown";
export type TrafficSourceCategory =
  | "direct"
  | "internal"
  | "organic_search"
  | "social"
  | "email"
  | "paid"
  | "campaign"
  | "referral"
  | "unknown";

export interface ITrafficLog extends Document {
  ip: string;
  ipVersion: "IPv4" | "IPv6" | "Unknown";
  country: string;
  countryCode: string;
  province: string;
  region: string;
  district: string;
  city: string;
  asn: string;
  geoProvider: "maxmind" | "cloudflare" | "none";
  geoLookupStatus: "resolved" | "not_found" | "unavailable" | "private";
  cfRayId?: string;
  userId?: string;
  visitorId?: string;
  eventType: TrafficEventType;
  deviceType: TrafficDeviceType;
  source: string;
  sourceCategory: TrafficSourceCategory;
  medium: string;
  referrerDomain: string;
  landingPage: string;
  utmSource: string;
  utmMedium: string;
  utmCampaign: string;
  utmTerm: string;
  utmContent: string;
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
    country: { type: String, default: "Unknown", maxlength: 100 },
    countryCode: { type: String, default: "UNKNOWN", maxlength: 7 },
    province: { type: String, default: "Unknown", maxlength: 100 },
    region: { type: String, default: "Unknown", maxlength: 100 },
    district: { type: String, default: "Unknown", maxlength: 100 },
    city: { type: String, default: "Unknown", maxlength: 100 },
    asn: { type: String, default: "Unknown", maxlength: 100 },
    geoProvider: {
      type: String,
      enum: ["maxmind", "cloudflare", "none"],
      default: "none",
    },
    geoLookupStatus: {
      type: String,
      enum: ["resolved", "not_found", "unavailable", "private"],
      default: "unavailable",
    },
    cfRayId: { type: String, maxlength: 64 },
    userId: { type: String },
    visitorId: { type: String, maxlength: 64 },
    eventType: {
      type: String,
      enum: ["pageview", "api"],
      default: "api",
      required: true,
    },
    deviceType: {
      type: String,
      enum: ["desktop", "mobile", "tablet", "bot", "unknown"],
      default: "unknown",
      required: true,
    },
    source: { type: String, default: "direct", maxlength: 120 },
    sourceCategory: {
      type: String,
      enum: [
        "direct",
        "internal",
        "organic_search",
        "social",
        "email",
        "paid",
        "campaign",
        "referral",
        "unknown",
      ],
      default: "direct",
      required: true,
    },
    medium: { type: String, default: "none", maxlength: 120 },
    referrerDomain: { type: String, default: "", maxlength: 120 },
    landingPage: { type: String, default: "/", maxlength: 180 },
    utmSource: { type: String, default: "", maxlength: 120 },
    utmMedium: { type: String, default: "", maxlength: 120 },
    utmCampaign: { type: String, default: "", maxlength: 120 },
    utmTerm: { type: String, default: "", maxlength: 120 },
    utmContent: { type: String, default: "", maxlength: 120 },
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
trafficLogSchema.index({ countryCode: 1, createdAt: -1 });
trafficLogSchema.index({ countryCode: 1, city: 1, createdAt: -1 });
trafficLogSchema.index({ city: 1, createdAt: -1 });
trafficLogSchema.index({ source: 1, createdAt: -1 });
trafficLogSchema.index({ sourceCategory: 1, createdAt: -1 });
trafficLogSchema.index({ visitorId: 1, createdAt: -1 });
trafficLogSchema.index({ eventType: 1, createdAt: -1 });
trafficLogSchema.index({ userId: 1, createdAt: -1 });

const TrafficLog: Model<ITrafficLog> =
  mongoose.models.TrafficLog ||
  mongoose.model<ITrafficLog>("TrafficLog", trafficLogSchema);

export default TrafficLog;
