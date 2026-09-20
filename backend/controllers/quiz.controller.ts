import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import QuizModel, { IQuiz } from "../models/quiz.model";
import mongoose from "mongoose";
import ExcelJS from "exceljs";

// public shape of a question — never leaks correctIndex/explanation
const toPublicQuestion = (q: IQuiz["questions"][number]) => ({
  questionText: q.questionText,
  options: q.options,
  marks: q.marks,
  timePerQuestion: q.timePerQuestion,
});

export const toPublicQuiz = (quiz: IQuiz) => {
  const obj = quiz.toObject({ virtuals: true }) as any;
  return {
    _id: obj._id,
    title: obj.title,
    description: obj.description,
    category: obj.category,
    type: obj.type,
    examType: obj.examType,
    difficulty: obj.difficulty,
    durationMinutes: obj.durationMinutes,
    isPremium: obj.isPremium,
    negativeMarking: obj.negativeMarking,
    isActive: obj.isActive,
    totalMarks: obj.totalMarks,
    questionCount: obj.questionCount,
    courseId: obj.courseId ?? null,
    questions: (obj.questions || []).map(toPublicQuestion),
    createdAt: obj.createdAt,
  };
};

// create quiz --- admin
interface ICreateQuizBody {
  title: string;
  description: string;
  category: string;
  type?: "Weekly" | "Course" | "Mock";
  examType?: string;
  difficulty?: string;
  durationMinutes?: number;
  isPremium?: boolean;
  negativeMarking?: boolean;
  isActive?: boolean;
  courseId?: string;
  questions: Array<{
    questionText: string;
    options: string[];
    correctIndex: number;
    explanation?: string;
    marks?: number;
    timePerQuestion?: number;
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

      if (data.courseId && !mongoose.Types.ObjectId.isValid(data.courseId)) {
        return next(new ErrorHandler("Invalid course id", 400));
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
      if (data.type !== undefined) quiz.type = data.type;
      if (data.examType !== undefined) quiz.examType = data.examType!;
      if (data.difficulty !== undefined) quiz.difficulty = data.difficulty!;
      if (data.durationMinutes !== undefined) quiz.durationMinutes = data.durationMinutes!;
      if (data.isPremium !== undefined) quiz.isPremium = data.isPremium!;
      if (data.negativeMarking !== undefined) quiz.negativeMarking = data.negativeMarking!;
      if (data.isActive !== undefined) quiz.isActive = data.isActive!;
      if (data.courseId !== undefined) {
        quiz.courseId =
          typeof data.courseId === "string" && data.courseId.trim()
            ? (data.courseId as any)
            : null;
      }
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

// ──────────────────────────────────────────────
// DOWNLOAD EXCEL TEMPLATE --- admin
// ──────────────────────────────────────────────
export const downloadQuizTemplate = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Super100";
      workbook.created = new Date();

      const sheet = workbook.addWorksheet("Quiz Import", {
        views: [{ state: "frozen", ySplit: 1 }],
      });

      // Column definitions
      sheet.columns = [
        { header: "Quiz Title*", key: "quizTitle", width: 30 },
        { header: "Description*", key: "description", width: 35 },
        { header: "Category*", key: "category", width: 20 },
        { header: "Exam Type", key: "examType", width: 15 },
        { header: "Difficulty", key: "difficulty", width: 14 },
        { header: "Duration (min)", key: "durationMinutes", width: 16 },
        { header: "Is Premium", key: "isPremium", width: 12 },
        { header: "Negative Marking", key: "negativeMarking", width: 18 },
        { header: "Question Text*", key: "questionText", width: 50 },
        { header: "Option A*", key: "optionA", width: 30 },
        { header: "Option B*", key: "optionB", width: 30 },
        { header: "Option C", key: "optionC", width: 30 },
        { header: "Option D", key: "optionD", width: 30 },
        { header: "Correct Answer*", key: "correctAnswer", width: 18 },
        { header: "Explanation", key: "explanation", width: 40 },
        { header: "Marks", key: "marks", width: 10 },
        { header: "Time per Question (sec)", key: "timePerQuestion", width: 24 },
      ];

      // Style header row
      const headerRow = sheet.getRow(1);
      headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };
      headerRow.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF2563EB" },
      };
      headerRow.alignment = { vertical: "middle", horizontal: "center" };

      // Add sample row
      sheet.addRow({
        quizTitle: "General Knowledge - Sample",
        description: "A sample quiz to demonstrate the template format",
        category: "GK",
        examType: "CEE",
        difficulty: "medium",
        durationMinutes: 15,
        isPremium: false,
        negativeMarking: false,
        questionText: "What is the capital of Nepal?",
        optionA: "Kathmandu",
        optionB: "Pokhara",
        optionC: "Lalitpur",
        optionD: "Biratnagar",
        correctAnswer: "A",
        explanation: "Kathmandu is the capital city of Nepal.",
        marks: 1,
        timePerQuestion: 30,
      });

      // Add data validation on Difficulty column (E)
      for (let row = 2; row <= 1002; row++) {
        sheet.getCell(`E${row}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: ['"easy,medium,hard"'],
        };
        // Correct Answer validation (N)
        sheet.getCell(`N${row}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: ['"A,B,C,D"'],
        };
        // Is Premium validation (G)
        sheet.getCell(`G${row}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: ['"TRUE,FALSE"'],
        };
        // Negative Marking validation (H)
        sheet.getCell(`H${row}`).dataValidation = {
          type: "list",
          allowBlank: true,
          formulae: ['"TRUE,FALSE"'],
        };
      }

      // Add an Instructions sheet
      const instrSheet = workbook.addWorksheet("Instructions");
      instrSheet.columns = [
        { header: "Field", key: "field", width: 22 },
        { header: "Required", key: "required", width: 12 },
        { header: "Description", key: "description", width: 70 },
      ];
      const instrHeader = instrSheet.getRow(1);
      instrHeader.font = { bold: true };
      instrHeader.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FFDC2626" },
      };

      const instructions = [
        { field: "Quiz Title*", required: "Yes", description: "Title of the quiz. Rows with the same title are grouped into one quiz." },
        { field: "Description*", required: "Yes", description: "Short description of the quiz." },
        { field: "Category*", required: "Yes", description: "Quiz category (e.g. GK, Science, Math)." },
        { field: "Exam Type", required: "No", description: "Exam type. Default: CEE." },
        { field: "Difficulty", required: "No", description: "easy, medium, or hard. Default: medium." },
        { field: "Duration (min)", required: "No", description: "Quiz duration in minutes. Default: 15." },
        { field: "Is Premium", required: "No", description: "TRUE or FALSE. Default: FALSE." },
        { field: "Negative Marking", required: "No", description: "TRUE or FALSE. If TRUE, wrong answers deduct marks. Default: FALSE." },
        { field: "Question Text*", required: "Yes", description: "The question text." },
        { field: "Option A*", required: "Yes", description: "First option." },
        { field: "Option B*", required: "Yes", description: "Second option." },
        { field: "Option C", required: "No", description: "Third option (optional)." },
        { field: "Option D", required: "No", description: "Fourth option (optional)." },
        { field: "Correct Answer*", required: "Yes", description: "A, B, C, or D — which option is correct." },
        { field: "Explanation", required: "No", description: "Explanation shown after the quiz." },
        { field: "Marks", required: "No", description: "Marks per question. Default: 1." },
        { field: "Time per Question (sec)", required: "No", description: "Time limit per question in seconds. Default: 30." },
      ];
      instructions.forEach((row) => instrSheet.addRow(row));

      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader(
        "Content-Disposition",
        "attachment; filename=quiz_import_template.xlsx"
      );

      await workbook.xlsx.write(res);
      res.end();
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// ──────────────────────────────────────────────
// BULK IMPORT QUIZ VIA EXCEL --- admin
// ──────────────────────────────────────────────
interface IExcelRow {
  quizTitle: string;
  description: string;
  category: string;
  examType?: string;
  difficulty?: string;
  durationMinutes?: number;
  isPremium?: boolean | string;
  negativeMarking?: boolean | string;
  questionText: string;
  optionA: string;
  optionB: string;
  optionC?: string;
  optionD?: string;
  correctAnswer: string;
  explanation?: string;
  marks?: number;
  timePerQuestion?: number;
}

const ANSWER_MAP: Record<string, number> = { A: 0, B: 1, C: 2, D: 3 };

export const bulkImportQuiz = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.file) {
        return next(new ErrorHandler("Please upload an Excel file (.xlsx)", 400));
      }

      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(req.file.buffer);

      // Try "Quiz Import" sheet first, fall back to first sheet
      const sheet =
        workbook.getWorksheet("Quiz Import") || workbook.worksheets[0];

      if (!sheet || sheet.rowCount < 2) {
        return next(
          new ErrorHandler("The Excel file is empty or has no data rows", 400)
        );
      }

      // Parse rows (skip header row 1)
      const rows: IExcelRow[] = [];
      const errors: string[] = [];

      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // skip header

        const quizTitle = String(row.getCell(1).text || "").trim();
        const description = String(row.getCell(2).text || "").trim();
        const category = String(row.getCell(3).text || "").trim();
        const questionText = String(row.getCell(9).text || "").trim();
        const optionA = String(row.getCell(10).text || "").trim();
        const optionB = String(row.getCell(11).text || "").trim();
        const optionC = String(row.getCell(12).text || "").trim();
        const optionD = String(row.getCell(13).text || "").trim();
        const correctAnswer = String(row.getCell(14).text || "").trim().toUpperCase();
        const explanation = String(row.getCell(15).text || "").trim();
        const examType = String(row.getCell(4).text || "").trim();
        const difficulty = String(row.getCell(5).text || "").trim();
        const durationRaw = row.getCell(6).text;
        const premiumRaw = String(row.getCell(7).text || "").trim();
        const negativeMarkingRaw = String(row.getCell(8).text || "").trim();
        const marksRaw = row.getCell(16).text;
        const timePerQuestionRaw = row.getCell(17).text;

        // Skip completely empty rows
        if (!quizTitle && !questionText) return;

        // Validate required fields
        if (!quizTitle) {
          errors.push(`Row ${rowNumber}: Quiz Title is required`);
          return;
        }
        if (!description) {
          errors.push(`Row ${rowNumber}: Description is required`);
          return;
        }
        if (!category) {
          errors.push(`Row ${rowNumber}: Category is required`);
          return;
        }
        if (!questionText) {
          errors.push(`Row ${rowNumber}: Question Text is required`);
          return;
        }
        if (!optionA || !optionB) {
          errors.push(
            `Row ${rowNumber}: At least Option A and Option B are required`
          );
          return;
        }
        if (!correctAnswer || !ANSWER_MAP.hasOwnProperty(correctAnswer)) {
          errors.push(
            `Row ${rowNumber}: Correct Answer must be A, B, C, or D`
          );
          return;
        }

        const options = [optionA, optionB];
        if (optionC) options.push(optionC);
        if (optionD) options.push(optionD);

        const correctIndex = ANSWER_MAP[correctAnswer];
        if (correctIndex >= options.length) {
          errors.push(
            `Row ${rowNumber}: Correct Answer "${correctAnswer}" is out of range for ${options.length} options`
          );
          return;
        }

        const durationMinutes = durationRaw
          ? parseInt(String(durationRaw), 10)
          : 15;
        const marks = marksRaw ? parseInt(String(marksRaw), 10) : 1;
        const timePerQuestion = timePerQuestionRaw
          ? parseInt(String(timePerQuestionRaw), 10)
          : 30;
        const isPremium =
          premiumRaw.toUpperCase() === "TRUE" || premiumRaw === "1";
        const negativeMarking =
          negativeMarkingRaw.toUpperCase() === "TRUE" || negativeMarkingRaw === "1";

        rows.push({
          quizTitle,
          description,
          category,
          examType: examType || "CEE",
          difficulty: difficulty || "medium",
          durationMinutes: isNaN(durationMinutes) ? 15 : durationMinutes,
          isPremium,
          negativeMarking,
          questionText,
          optionA,
          optionB,
          optionC,
          optionD,
          correctAnswer,
          explanation,
          marks: isNaN(marks) ? 1 : marks,
          timePerQuestion: isNaN(timePerQuestion) ? 30 : timePerQuestion,
        });
      });

      if (errors.length > 0) {
        return next(
          new ErrorHandler(
            `Validation errors:\n${errors.join("\n")}`,
            400
          )
        );
      }

      if (rows.length === 0) {
        return next(
          new ErrorHandler("No valid question rows found in the file", 400)
        );
      }

      // Group rows by quizTitle
      const quizMap = new Map<
        string,
        {
          title: string;
          description: string;
          category: string;
          examType: string;
          difficulty: string;
          durationMinutes: number;
          isPremium: boolean;
          negativeMarking: boolean;
          questions: IQuiz["questions"];
        }
      >();

      for (const row of rows) {
        if (!quizMap.has(row.quizTitle)) {
          quizMap.set(row.quizTitle, {
            title: row.quizTitle,
            description: row.description,
            category: row.category,
            examType: row.examType || "CEE",
            difficulty: row.difficulty || "medium",
            durationMinutes: row.durationMinutes || 15,
            isPremium: !!row.isPremium,
            negativeMarking: !!row.negativeMarking,
            questions: [],
          });
        }
        quizMap.get(row.quizTitle)!.questions.push({
          questionText: row.questionText,
          options: [row.optionA, row.optionB, row.optionC, row.optionD].filter(
            Boolean
          ) as string[],
          correctIndex: ANSWER_MAP[row.correctAnswer],
          explanation: row.explanation || "",
          marks: row.marks || 1,
          timePerQuestion: row.timePerQuestion || 30,
        });
      }

      // Insert quizzes into DB
      const created: IQuiz[] = [];
      for (const quizData of quizMap.values()) {
        const quiz = await QuizModel.create(quizData);
        created.push(quiz);
      }

      res.status(201).json({
        success: true,
        message: `${created.length} quiz(z) imported successfully with ${rows.length} total questions`,
        quizzes: created.map((q) => ({
          _id: q._id,
          title: q.title,
          category: q.category,
          questionCount: q.questions.length,
        })),
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
