import mongoose, { Document, Model, Schema } from "mongoose";

// an announcement shown as a popup on the website homepage; when created it is
// also sent to every student as an in-app + phone notification
export interface IPopup extends Document {
  title: string;
  message: string;
  image?: { public_id?: string; url?: string };
  linkUrl: string;
  linkText: string;
  isActive: boolean;
  notifiedCount: number;
}

const popupSchema = new Schema<IPopup>(
  {
    title: { type: String, required: [true, "Please enter a title"], trim: true },
    message: { type: String, default: "", trim: true },
    image: { public_id: String, url: String },
    linkUrl: { type: String, default: "", trim: true },
    linkText: { type: String, default: "", trim: true },
    isActive: { type: Boolean, default: true, index: true },
    notifiedCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const PopupModel: Model<IPopup> = mongoose.model("Popup", popupSchema);

export default PopupModel;
