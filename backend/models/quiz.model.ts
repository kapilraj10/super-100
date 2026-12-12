import mongoose, { Document, Model, Schema } from "mongoose";

// Weekly and Course are legacy values kept so older quizzes still validate
export type QuizType = "Quiz" | "Exam" | "Mock" | "Weekly" | "Course";

export interface IQuizQuestion {
  questionText: string;
  image?: string;
  options: string[];
  optionImages?: string[]; // parallel to options; "" where an option has no image
  correctIndex: number;
  explanation?: string;
  marks: number;
  timePerQuestion?: number;
}

export interface IQuiz extends Document {
  contentRevision?: string;
  title: string;
  description: string;
  category: string;
  unit: string; // optional, one of the category's units; "" for a full-subject test
  type: QuizType;
  mockDate: string; // "YYYY-MM-DD", Mock only — see utils/quizSchedule.ts
  examType: string;
  difficulty: string;
  durationMinutes: number;
  questions: IQuizQuestion[];
  isPremium: boolean;
  negativeMarking: boolean;
  isActive: boolean;
  totalMarks: number;
  questionCount: number;
  courseId?: mongoose.Schema.Types.ObjectId;
}

const questionSchema = new Schema<IQuizQuestion>(
  {
    // text may be empty when the question is an image
    questionText: {
      type: String,
      default: "",
    },
    image: {
      type: String,
      default: "",
    },
    options: {
      type: [String],
      required: [true, "Options are required"],
      validate: {
        validator: (options: string[]) => options.length >= 2,
        message: "A question must have at least 2 options",
      },
    },
    optionImages: {
      type: [String],
      default: [],
    },
    correctIndex: {
      type: Number,
      required: [true, "Correct option index is required"],
      min: 0,
    },
    explanation: {
      type: String,
      default: "",
    },
    marks: {
      type: Number,
      default: 1,
      min: 1,
    },
    timePerQuestion: {
      type: Number,
      default: 30,
      min: 0,
    },
  },
  { _id: false }
);

const quizSchema = new Schema<IQuiz>(
  {
    title: {
      type: String,
      required: [true, "Please enter quiz title"],
    },
    description: {
      type: String,
      required: [true, "Please enter quiz description"],
    },
    category: {
      type: String,
      required: [true, "Please enter quiz category"],
    },
    unit: {
      type: String,
      default: "",
    },
    type: {
      type: String,
      enum: ["Quiz", "Exam", "Mock", "Weekly", "Course"],
      default: "Quiz",
    },
    mockDate: {
      type: String,
      default: "",
    },
    examType: {
      type: String,
      default: "CEE",
    },
    difficulty: {
      type: String,
      enum: ["easy", "medium", "hard"],
      default: "medium",
    },
    durationMinutes: {
      type: Number,
      default: 15,
      min: 1,
    },
    questions: {
      type: [questionSchema],
      validate: {
        validator: (questions: IQuizQuestion[]) => questions.length > 0,
        message: "A quiz must have at least one question",
      },
    },
    contentRevision: String,
    isPremium: {
      type: Boolean,
      default: false,
    },
    negativeMarking: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    courseId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Course",
      default: null,
    },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

quizSchema.virtual("totalMarks").get(function (this: IQuiz) {
  return this.questions.reduce((sum, q) => sum + (q.marks || 0), 0);
});

quizSchema.virtual("questionCount").get(function (this: IQuiz) {
  return this.questions.length;
});

const QuizModel: Model<IQuiz> = mongoose.model("Quiz", quizSchema);

export default QuizModel;
