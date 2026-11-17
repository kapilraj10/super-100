import mongoose, { Document, Model, Schema } from "mongoose";

// single document holding the editable About page content
export interface IAboutPage extends Document {
  key: string;
  heading: string;
  intro: string;
  storyTitle: string;
  story: string; // paragraphs separated by blank lines
  image?: { public_id: string; url: string };
}

const aboutPageSchema = new Schema<IAboutPage>(
  {
    key: { type: String, default: "about", unique: true },
    heading: { type: String, default: "", trim: true, maxlength: 120 },
    intro: { type: String, default: "", trim: true, maxlength: 1000 },
    storyTitle: { type: String, default: "", trim: true, maxlength: 120 },
    story: { type: String, default: "", trim: true, maxlength: 5000 },
    image: { public_id: String, url: String },
  },
  { timestamps: true }
);

const AboutPageModel: Model<IAboutPage> = mongoose.model("AboutPage", aboutPageSchema);

export default AboutPageModel;
