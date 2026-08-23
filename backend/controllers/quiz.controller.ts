import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import QuizModel, { IQuiz } from "../models/quiz.model";

// public shape of a question — never leaks correctIndex/explanation
const toPublicQuestion = (q: IQuiz["questions"][number]) => ({
  questionText: q.questionText,
  options: q.options,
  marks: q.marks,
});

export const toPublicQuiz = (quiz: IQuiz) => {
  const obj = quiz.toObject({ virtuals: true }) as any;
  return {
    _id: obj._id,
    title: obj.title,
    description: obj.description,
    category: obj.category,
    examType: obj.examType,
    difficulty: obj.difficulty,
    durationMinutes: obj.durationMinutes,
    isPremium: obj.isPremium,
    isActive: obj.isActive,
    totalMarks: obj.totalMarks,
    questionCount: obj.questionCount,
    questions: (obj.questions || []).map(toPublicQuestion),
    createdAt: obj.createdAt,
  };
};

// create quiz --- admin
interface ICreateQuizBody {
  title: string;
  description: string;
  category: string;
  examType?: string;
  difficulty?: string;
  durationMinutes?: number;
  isPremium?: boolean;
  isActive?: boolean;
  questions: Array<{
    questionText: string;
    options: string[];
    correctIndex: number;
    explanation?: string;
    marks?: number;
  }>;
}

export const uploadQuiz = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req.body as ICreateQuizBody;

      if (!data.questions || !Array.isArray(data.questions) || data.questions.length === 0) {
        return next(new ErrorHandler("A quiz must contain at least one question", 400));
      }

      for (let i = 0; i < data.questions.length; i++) {
        const q = data.questions[i];
        if (!q.questionText || !q.options || q.options.length < 2) {
          return next(new ErrorHandler(`Question ${i + 1} needs text and at least 2 options`, 400));
        }
        if (
          typeof q.correctIndex !== "number" ||
          q.correctIndex < 0 ||
          q.correctIndex >= q.options.length
        ) {
          return next(new ErrorHandler(`Question ${i + 1} has an invalid correct option index`, 400));
        }
      }

      const quiz = await QuizModel.create(data);

      res.status(201).json({
        success: true,
        quiz,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// edit quiz --- admin
export const editQuiz = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const quiz = await QuizModel.findById(id);

      if (!quiz) {
        return next(new ErrorHandler("Quiz not found", 404));
      }

      const data = req.body as Partial<ICreateQuizBody>;
      if (data.title !== undefined) quiz.title = data.title;
      if (data.description !== undefined) quiz.description = data.description;
      if (data.category !== undefined) quiz.category = data.category;
      if (data.examType !== undefined) quiz.examType = data.examType!;
      if (data.difficulty !== undefined) quiz.difficulty = data.difficulty!;
      if (data.durationMinutes !== undefined) quiz.durationMinutes = data.durationMinutes!;
      if (data.isPremium !== undefined) quiz.isPremium = data.isPremium!;
      if (data.isActive !== undefined) quiz.isActive = data.isActive!;
      if (data.questions !== undefined && Array.isArray(data.questions)) {
        for (let i = 0; i < data.questions.length; i++) {
          const q = data.questions[i];
          if (!q.questionText || !q.options || q.options.length < 2) {
            return next(new ErrorHandler(`Question ${i + 1} needs text and at least 2 options`, 400));
          }
          if (
            typeof q.correctIndex !== "number" ||
            q.correctIndex < 0 ||
            q.correctIndex >= q.options.length
          ) {
            return next(new ErrorHandler(`Question ${i + 1} has an invalid correct option index`, 400));
          }
        }
        quiz.questions = data.questions as IQuiz["questions"];
      }

      await quiz.save();

      res.status(200).json({
        success: true,
        quiz,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// delete quiz --- admin
export const deleteQuiz = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const quiz = await QuizModel.findById(id);

      if (!quiz) {
        return next(new ErrorHandler("Quiz not found", 404));
      }

      await quiz.deleteOne({ _id: id });

      res.status(200).json({
        success: true,
        message: "Quiz deleted successfully",
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// get all quizzes --- public (answers stripped)
export const getAllQuizzes = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { category, examType, premium } = req.query as {
        category?: string;
        examType?: string;
        premium?: string;
      };

      const query: Record<string, unknown> = { isActive: true };
      if (category) query.category = category;
      if (examType) query.examType = examType;
      if (premium === "true" || premium === "false") {
        query.isPremium = premium === "true";
      }

      const quizzes = await QuizModel.find(query).sort({ createdAt: -1 });

      res.status(200).json({
        success: true,
        quizzes: quizzes.map(toPublicQuiz),
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// get single quiz --- public (answers stripped)
export const getSingleQuiz = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const quiz = await QuizModel.findById(id);

      if (!quiz || !quiz.isActive) {
        return next(new ErrorHandler("Quiz not found", 404));
      }

      res.status(200).json({
        success: true,
        quiz: toPublicQuiz(quiz),
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// get all quizzes incl inactive --- admin
export const getAdminQuizzes = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const quizzes = await QuizModel.find().sort({ createdAt: -1 });

      res.status(200).json({
        success: true,
        quizzes,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// distinct active categories --- public
export const getQuizCategories = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const categories = await QuizModel.distinct("category", { isActive: true });

      res.status(200).json({
        success: true,
        categories,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
