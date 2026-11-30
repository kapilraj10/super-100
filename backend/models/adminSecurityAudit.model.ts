import mongoose, { Document, Model, Schema } from "mongoose";

export interface IAdminSecurityAudit extends Document {
  action: "IP_BLOCKED" | "IP_UNBLOCKED";
  adminId: string;
  clientIp: string;
  blockId: string;
  cidr: string;
  reason: string;
  createdAt: Date;
}

const adminSecurityAuditSchema = new Schema<IAdminSecurityAudit>(
  {
    action: { type: String, enum: ["IP_BLOCKED", "IP_UNBLOCKED"], required: true },
    adminId: { type: String, required: true },
    clientIp: { type: String, required: true },
    blockId: { type: String, required: true },
    cidr: { type: String, required: true },
    reason: { type: String, required: true, maxlength: 240 },
    createdAt: { type: Date, required: true, default: Date.now },
  },
  { versionKey: false }
);

adminSecurityAuditSchema.index({ createdAt: -1 });
adminSecurityAuditSchema.index({ adminId: 1, createdAt: -1 });
adminSecurityAuditSchema.index({ cidr: 1, createdAt: -1 });

const AdminSecurityAudit: Model<IAdminSecurityAudit> =
  mongoose.models.AdminSecurityAudit ||
  mongoose.model<IAdminSecurityAudit>("AdminSecurityAudit", adminSecurityAuditSchema);

export default AdminSecurityAudit;
