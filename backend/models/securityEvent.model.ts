import mongoose, { Document, Model, Schema } from "mongoose";

const retentionDays = Number(process.env.SECURITY_EVENT_RETENTION_DAYS ?? 180);
if (!Number.isSafeInteger(retentionDays) || retentionDays < 1 || retentionDays > 3650) {
  throw new Error("SECURITY_EVENT_RETENTION_DAYS must be an integer from 1 to 3650");
}

export const SECURITY_EVENT_TYPES = [
  "LOGIN_SUCCESS",
  "LOGIN_FAILURE",
  "LOGOUT",
  "JWT_VALIDATION_FAILURE",
  "REFRESH_TOKEN_REUSE",
  "OTP_ABUSE",
  "RATE_LIMIT_EXCEEDED",
  "SUSPICIOUS_API_ACTIVITY",
  "UNAUTHORIZED_COURSE_ACCESS",
  "PAYMENT_VERIFICATION_FAILURE",
  "VDOCIPHER_ACCESS_DENIED",
  "IP_BLOCKED",
  "IP_UNBLOCKED",
  "ADMIN_SECURITY_ACTION",
] as const;

export type SecurityEventType = (typeof SECURITY_EVENT_TYPES)[number];
export type SecuritySeverity = "LOW" | "MEDIUM" | "HIGH" | "CRITICAL";

export interface ISecurityEvent extends Document {
  eventType: SecurityEventType;
  severity: SecuritySeverity;
  ip: string;
  userId?: string;
  endpoint: string;
  method: string;
  statusCode: number;
  description: string;
  source: "application" | "cloudflare";
  createdAt: Date;
}

const securityEventSchema = new Schema<ISecurityEvent>(
  {
    eventType: { type: String, enum: SECURITY_EVENT_TYPES, required: true },
    severity: {
      type: String,
      enum: ["LOW", "MEDIUM", "HIGH", "CRITICAL"],
      required: true,
    },
    ip: { type: String, required: true },
    userId: { type: String },
    endpoint: { type: String, required: true, maxlength: 180 },
    method: { type: String, required: true, maxlength: 10 },
    statusCode: { type: Number, required: true },
    description: { type: String, required: true, maxlength: 240 },
    source: {
      type: String,
      enum: ["application", "cloudflare"],
      default: "application",
    },
    createdAt: { type: Date, required: true, default: Date.now },
  },
  { versionKey: false }
);

securityEventSchema.index(
  { createdAt: 1 },
  { expireAfterSeconds: retentionDays * 24 * 60 * 60 }
);
securityEventSchema.index({ severity: 1, createdAt: -1 });
securityEventSchema.index({ eventType: 1, createdAt: -1 });
securityEventSchema.index({ ip: 1, createdAt: -1 });

const SecurityEvent: Model<ISecurityEvent> =
  mongoose.models.SecurityEvent ||
  mongoose.model<ISecurityEvent>("SecurityEvent", securityEventSchema);

export default SecurityEvent;
