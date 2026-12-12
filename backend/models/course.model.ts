import mongoose, { Document, Model, Schema } from "mongoose";
import { IUser } from "./user.model";

export interface IComment extends Document {
  user: IUser;
  question: string;
  questionReplies: IComment[];
}

interface IReview extends Document {
  user: IUser;
  rating?: number;
  comment: string;
  commentReplies?: IReview[];
}

interface ILink extends Document {
  title: string;
  url: string;
}

interface ICourseData extends Document {
  title: string;
  description: string;
  videoUrl: string;
  videoThumbnail: object;
  videoSection: string;
  // curriculum hierarchy: subject (e.g. Biology) → unit → chapter → videos.
  // videoSection mirrors `chapter` so older clients keep grouping correctly.
  subject: string;
  unit: string;
  chapter: string;
  videoLength: number;
  videoPlayer: string;
  links: ILink[];
  suggestion: string;
  questions: IComment[];
}

// uploaded study material for a course — slides (presentation pages) and notes
// (documents). admin-only create; surfaced as paid content after purchase.
// per-subject pricing. A subject listed here can be bought on its own; the
// course price is the sum of all subject prices (computed on save).
export interface ISubjectPrice {
  subject: string;
  price: number;
  estimatedPrice?: number;
}

interface ICourseMaterial {
  title: string;
  public_id: string;
  url: string;
  // curriculum hierarchy (subject-based batches): mirrors the content's
  // subject → unit → chapter so notes/slides can be grouped chapter-wise.
  subject?: string;
  unit?: string;
  chapter?: string;
}

 export interface ICourse extends Document {
  name: string;
  description: string;
  categories: string;
  price: number;
  estimatedPrice?: number;
  subjectPrices: ISubjectPrice[];
  thumbnail: object;
  tags: string;
  level: string;
  demoUrl: string;
  benefits: { title: string }[];
  prerequisites: { title: string }[];
  reviews: IReview[];
  courseData: ICourseData[];
  ratings?: number;
  purchased: number;
  liveClasses: mongoose.Schema.Types.ObjectId[];
  quizzes: mongoose.Schema.Types.ObjectId[];
  slides: ICourseMaterial[];
  notes: ICourseMaterial[];
  // batch ↔ subject (many-to-many). When `usesSubjects` is true the content
  // lives in Subject → Chapter → Content and courseData/notes/slides are a
  // read-only mirror rebuilt by services/subject.service.ts.
  subjects: mongoose.Types.ObjectId[];
  usesSubjects: boolean;
  // access validity in days after approval; empty/0 = lifetime
  validityDays?: number;
}

const reviewSchema = new Schema<IReview>({
  user: Object,
  rating: {
    type: Number,
    default: 0,
  },
  comment: String,
  commentReplies: [Object],
},{timestamps:true});

const linkSchema = new Schema<ILink>({
  title: String,
  url: String,
});

const commentSchema = new Schema<IComment>({
  user: Object,
  question: String,
  questionReplies: [Object],
},{timestamps:true});

const courseDataSchema = new Schema<ICourseData>({
  videoUrl: String,
  videoThumbnail: Object,
  title: String,
  videoSection: String,
  subject: { type: String, default: "" },
  unit: { type: String, default: "" },
  chapter: { type: String, default: "" },
  description: String,
  videoLength: Number,
  videoPlayer: String,
  links: [linkSchema],
  suggestion: String,
  questions: [commentSchema],
});

const courseSchema = new Schema<ICourse>({
  name: {
    type: String,
    required: true,
  },
  description: {
    type: String,
    required: true,
  },
  categories:{
    type:String,
    required: true,
  },
  price: {
    type: Number,
    required: true,
  },
  estimatedPrice: {
    type: Number,
  },
  subjectPrices: [
    {
      _id: false,
      subject: { type: String, required: true },
      price: { type: Number, default: 0, min: 0 },
      estimatedPrice: { type: Number },
    },
  ],
  thumbnail: {
    public_id: {
      type: String,
    },
    url: {
      type: String,
    },
  },
  tags:{
    type: String,
    required: true,
  },
  level:{
    type: String,
    required: true,
  },
  demoUrl:{
    type: String,
    required: true,
  },
  benefits: [{title: String}],
  prerequisites: [{title: String}],
  reviews: [reviewSchema],
   courseData: [courseDataSchema],
   ratings:{
     type: Number,
     default: 0,
   },
   purchased:{
    type: Number,
    default: 0,
   },
   liveClasses: [
     {
       type: mongoose.Schema.Types.ObjectId,
       ref: "LiveClass",
     },
   ],
   quizzes: [
     {
       type: mongoose.Schema.Types.ObjectId,
       ref: "Quiz",
     },
   ],
   slides: [
     {
       title: String,
       public_id: String,
       url: String,
       subject: { type: String, default: "" },
       unit: { type: String, default: "" },
       chapter: { type: String, default: "" },
     },
   ],
   notes: [
     {
       title: String,
       public_id: String,
       url: String,
       subject: { type: String, default: "" },
       unit: { type: String, default: "" },
       chapter: { type: String, default: "" },
     },
   ],
   subjects: [
     {
       type: mongoose.Schema.Types.ObjectId,
       ref: "Subject",
       index: true,
     },
   ],
   usesSubjects: { type: Boolean, default: false },
   validityDays: { type: Number, min: 0 },
},{timestamps: true});


// Quiz start also supports courses that reference a quiz without its own courseId.
courseSchema.index({ quizzes: 1 }, { sparse: true });
const CourseModel: Model<ICourse> = mongoose.model("Course", courseSchema);

export default CourseModel;
