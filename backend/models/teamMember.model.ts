import mongoose, { Document, Model, Schema } from "mongoose";

// "Our team" members shown on the About page, managed by the admin
export interface ITeamMember extends Document {
  name: string;
  role: string;
  bio: string;
  photo?: { public_id: string; url: string };
  order: number;
  isPublished: boolean;
}

const teamMemberSchema = new Schema<ITeamMember>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    role: { type: String, default: "", trim: true, maxlength: 80 },
    bio: { type: String, default: "", trim: true, maxlength: 400 },
    photo: { public_id: String, url: String },
    order: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true }
);

const TeamMemberModel: Model<ITeamMember> = mongoose.model("TeamMember", teamMemberSchema);

export default TeamMemberModel;
