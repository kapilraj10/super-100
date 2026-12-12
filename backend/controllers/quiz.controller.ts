import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import QuizModel, { IQuiz } from "../models/quiz.model";
import {
  getAllowedQuizCategories,
  getQuizCategoryTree,
  matchCategory,
  quizCategoryError,
  resolveUnit,
  unitError,
} from "../utils/categories";
import { isDateKey, withMockStatus } from "../utils/quizSchedule";
import mongoose from "mongoose";
import ExcelJS from "exceljs";
import { uploadMedia } from "../utils/media";
import { cachedQuizData, invalidateQuizCache } from "../utils/quizCache";
import { randomUUID } from "crypto";
import { toPublicQuestion } from "../utils/quizQuestions";

export const toPublicQuiz = (quiz: IQuiz) => {
  const obj = quiz.toObject({ virtuals: true }) as any;
  return {
    _id: obj._id,
    title: obj.title,
    description: obj.description,
    category: obj.category,
    unit: obj.unit ?? "",
    type: obj.type,
    mockDate: obj.mockDate ?? "",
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

const quizSummaryProjection = {
  title: 1,
  description: 1,
  category: 1,
  unit: 1,
  type: 1,
  mockDate: 1,
  examType: 1,
  difficulty: 1,
  durationMinutes: 1,
  isPremium: 1,
  negativeMarking: 1,
  isActive: 1,
  courseId: 1,
  createdAt: 1,
  questionCount: {
    $size: { $ifNull: ["$questions", []] },
  },
  totalMarks: {
    $sum: {
      $map: {
        input: { $ifNull: ["$questions", []] },
        as: "question",
        in: {
          $cond: [
            { $eq: [{ $type: "$$question.marks" }, "missing"] },
            1,
            { $ifNull: ["$$question.marks", 0] },
          ],
        },
      },
    },
  },
};

// create quiz --- admin
interface ICreateQuizBody {
  title: string;
  description: string;
  category: string;
  unit?: string;
  type?: IQuiz["type"];
  mockDate?: string;
  examType?: string;
  difficulty?: string;
  durationMinutes?: number;
  isPremium?: boolean;
  negativeMarking?: boolean;
  isActive?: boolean;
  courseId?: string;
  questions: Array<{
    questionText: string;
    image?: string;
    options: string[];
    optionImages?: string[];
    correctIndex: number;
    explanation?: string;
    marks?: number;
    timePerQuestion?: number;
  }>;
}

const MOCK_DATE_REQUIRED = "Please choose the date for this mock test";

const isImageUrl = (v: unknown) =>
  typeof v === "string" && /^https?:\/\//i.test(v.trim());

// validates admin-submitted questions and normalises images in place; returns
// an error message or null. An option (and the question itself) may be text,
// an image, or both.
const prepareQuestions = (questions: ICreateQuizBody["questions"]): string | null => {
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const n = `Question ${i + 1}`;
    if (!q || !Array.isArray(q.options)) return `${n} needs at least 2 options`;
    q.questionText = String(q.questionText ?? "").trim();
    q.image = isImageUrl(q.image) ? q.image!.trim() : "";
    if (!q.questionText && !q.image) return `${n} needs text or an image`;

    q.options = q.options.map((o) => String(o ?? "").trim());
    const images = Array.isArray(q.optionImages) ? q.optionImages : [];
    q.optionImages = q.options.map((_, j) => (isImageUrl(images[j]) ? images[j].trim() : ""));
    if (q.options.length < 2) return `${n} needs at least 2 options`;
    const empty = q.options.findIndex((o, j) => !o && !q.optionImages![j]);
    if (empty !== -1) return `${n}: option ${String.fromCharCode(65 + empty)} needs text or an image`;

    if (
      typeof q.correctIndex !== "number" ||
      q.correctIndex < 0 ||
      q.correctIndex >= q.options.length
    ) {
      return `${n} has an invalid correct option index`;
    }
  }
  return null;
};

export const uploadQuiz = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const data = req.body as ICreateQuizBody;

      const tree = await getQuizCategoryTree();
      const allowed = tree.map((c) => c.title);
      const category = matchCategory(data.category, allowed);
      if (!category) {
        return next(new ErrorHandler(quizCategoryError(allowed), 400));
      }
      data.category = category;

      const unit = resolveUnit(data.unit, category, tree);
      if (unit === null) {
        return next(new ErrorHandler(unitError(data.unit, category), 400));
      }
      data.unit = unit;

      if (data.type === "Mock") {
        if (!isDateKey(data.mockDate)) {
          return next(new ErrorHandler(MOCK_DATE_REQUIRED, 400));
        }
      } else {
        data.mockDate = "";
      }

      if (!data.questions || !Array.isArray(data.questions) || data.questions.length === 0) {
        return next(new ErrorHandler("A quiz must contain at least one question", 400));
      }

      const questionError = prepareQuestions(data.questions);
      if (questionError) {
        return next(new ErrorHandler(questionError, 400));
      }

      if (data.courseId && !mongoose.Types.ObjectId.isValid(data.courseId)) {
        return next(new ErrorHandler("Invalid course id", 400));
      }

      const quiz = await QuizModel.create(data);
      await invalidateQuizCache();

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
      if (data.category !== undefined || data.unit !== undefined) {
        const tree = await getQuizCategoryTree();
        if (data.category !== undefined) {
          const allowed = tree.map((c) => c.title);
          const category = matchCategory(data.category, allowed);
          if (!category) {
            return next(new ErrorHandler(quizCategoryError(allowed), 400));
          }
          quiz.category = category;
        }
        const requested = data.unit ?? quiz.unit;
        const unit = resolveUnit(requested, quiz.category, tree);
        if (unit === null) {
          return next(new ErrorHandler(unitError(requested, quiz.category), 400));
        }
        quiz.unit = unit;
      }
      if (data.type !== undefined) quiz.type = data.type;
      // the Premium/Active toggles send neither field, so an undated older mock
      // can still be toggled; the edit form always sends type
      if (data.type !== undefined || data.mockDate !== undefined) {
        if (quiz.type === "Mock") {
          const date = data.mockDate ?? quiz.mockDate;
          if (!isDateKey(date)) {
            return next(new ErrorHandler(MOCK_DATE_REQUIRED, 400));
          }
          quiz.mockDate = date;
        } else {
          quiz.mockDate = "";
        }
      }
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
        if (data.questions.length === 0) {
          return next(new ErrorHandler("A quiz must contain at least one question", 400));
        }
        const questionError = prepareQuestions(data.questions);
        if (questionError) {
          return next(new ErrorHandler(questionError, 400));
        }
        quiz.questions = data.questions as IQuiz["questions"];
      }

      if (quiz.isModified("questions") || quiz.isModified("negativeMarking")) {
        quiz.contentRevision = randomUUID();
      }
      await quiz.save();
      await invalidateQuizCache();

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
      await invalidateQuizCache();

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
      const { category, examType, premium } = req.query;
      if ([category, examType, premium].some((value) =>
        value !== undefined && (typeof value !== "string" || value.length > 160))) {
        return next(new ErrorHandler("Invalid quiz filter", 400));
      }

      const query: Record<string, unknown> = { isActive: true };
      if (category) query.category = category;
      if (examType) query.examType = examType;
      if (premium === "true" || premium === "false") {
        query.isPremium = premium === "true";
      }

      const key = `list:${JSON.stringify(query)}`;
      const quizzes = await cachedQuizData(key, async () =>
        QuizModel.aggregate([
          { $match: query },
          { $sort: { createdAt: -1 } },
          { $project: quizSummaryProjection },
        ]),
      );

      res.status(200).json({
        success: true,
        quizzes: quizzes.map(withMockStatus),
      });
    } catch (error: any) {
      console.error(JSON.stringify({ event: "quiz.catalog_failed", error: error?.name }));
      return next(new ErrorHandler("Could not load quizzes. Please retry.", 503));
    }
  }
);

// get single quiz --- public (answers stripped)
export const getSingleQuiz = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      if (!mongoose.Types.ObjectId.isValid(id)) {
        return next(new ErrorHandler("Quiz not found", 404));
      }

      const summary = req.query.summary === "true";
      const quiz = await cachedQuizData(`one:${id}:${summary ? "summary" : "full"}`, async () => {
        if (summary) {
          const [metadata] = await QuizModel.aggregate([
            { $match: {
              _id: new mongoose.Types.ObjectId(id),
              $or: [{ isActive: true }, { isActive: { $exists: false } }],
            } },
            { $project: quizSummaryProjection },
          ]).option({ maxTimeMS: 5000 });
          return metadata ?? null;
        }
        const doc = await QuizModel.findById(id);
        return doc && doc.isActive ? toPublicQuiz(doc) : null;
      });

      if (!quiz) {
        return next(new ErrorHandler("Quiz not found", 404));
      }

      res.status(200).json({
        success: true,
        quiz: withMockStatus(quiz),
      });
    } catch (error: any) {
      console.error(JSON.stringify({ event: "quiz.details_failed", error: error?.name }));
      return next(new ErrorHandler("Could not load the quiz. Please retry.", 503));
    }
  }
);

// get all quizzes incl inactive --- admin
export const getAdminQuizzes = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const quizzes = await QuizModel.aggregate([
        { $sort: { createdAt: -1 } },
        { $project: quizSummaryProjection },
      ]);

      res.status(200).json({
        success: true,
        quizzes,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// get a single quiz with answer data --- admin
export const getAdminQuiz = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      if (!mongoose.Types.ObjectId.isValid(id)) {
        return next(new ErrorHandler("Quiz not found", 404));
      }

      const quiz = await QuizModel.findById(id);
      if (!quiz) {
        return next(new ErrorHandler("Quiz not found", 404));
      }

      res.status(200).json({ success: true, quiz });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// distinct active categories --- public
export const getQuizCategories = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const categories = await cachedQuizData("categories", () =>
        QuizModel.distinct("category", { isActive: true }),
      );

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
      const allowed = await getAllowedQuizCategories();
      // Excel caps an inline dropdown list at 255 chars and splits on commas
      const categoryList = allowed.filter((c) => !c.includes(",")).join(",");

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
        { header: "Unit", key: "unit", width: 20 },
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
        quizTitle: "Sample Quiz",
        description: "A sample quiz to demonstrate the template format",
        category: allowed[0] ?? "",
        examType: "CEE",
        difficulty: "medium",
        durationMinutes: 15,
        isPremium: false,
        negativeMarking: false,
        questionText: "What is the SI unit of force?",
        optionA: "Newton",
        optionB: "Joule",
        optionC: "Watt",
        optionD: "Pascal",
        correctAnswer: "A",
        explanation: "Force is measured in newtons (N).",
        marks: 1,
        timePerQuestion: 30,
      });

      // Add data validation on Difficulty column (E)
      for (let row = 2; row <= 1002; row++) {
        // Category dropdown (C) — the categories managed on the website
        if (categoryList && categoryList.length <= 255) {
          sheet.getCell(`C${row}`).dataValidation = {
            type: "list",
            allowBlank: false,
            formulae: [`"${categoryList}"`],
            showErrorMessage: true,
            errorTitle: "Invalid category",
            error: quizCategoryError(allowed),
          };
        }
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
        { field: "Category*", required: "Yes", description: `Pick from the dropdown. Allowed: ${allowed.join(", ")}. Manage the list under Quiz Categories.` },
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
        { field: "Unit", required: "No", description: "Unit inside the category, e.g. Mechanics in Physics. Must already exist under Quiz Categories. Blank for a full-subject test." },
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
  unit?: string;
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
      // Pass an ArrayBuffer covering exactly the uploaded bytes.
      await workbook.xlsx.load(new Uint8Array(req.file.buffer).buffer);

      // Try "Quiz Import" sheet first, fall back to first sheet
      const sheet =
        workbook.getWorksheet("Quiz Import") || workbook.worksheets[0];

      if (!sheet || sheet.rowCount < 2) {
        return next(
          new ErrorHandler("The Excel file is empty or has no data rows", 400)
        );
      }

      // Parse rows (skip header row 1)
      const tree = await getQuizCategoryTree();
      const allowed = tree.map((c) => c.title);
      const rows: IExcelRow[] = [];
      const errors: string[] = [];

      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return; // skip header

        const quizTitle = String(row.getCell(1).text || "").trim();
        const description = String(row.getCell(2).text || "").trim();
        const categoryRaw = String(row.getCell(3).text || "").trim();
        const category = matchCategory(categoryRaw, allowed);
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
        const unitRaw = String(row.getCell(18).text || "").trim();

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
        if (!categoryRaw) {
          errors.push(`Row ${rowNumber}: Category is required`);
          return;
        }
        if (!category) {
          errors.push(`Row ${rowNumber}: "${categoryRaw}" is not allowed. ${quizCategoryError(allowed)}`);
          return;
        }
        const unit = resolveUnit(unitRaw, category, tree);
        if (unit === null) {
          errors.push(`Row ${rowNumber}: ${unitError(unitRaw, category)}`);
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
          unit,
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
          unit: string;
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
            unit: row.unit || "",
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
      if (created.length) await invalidateQuizCache();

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

// upload one question/option image (admin) — returns its hosted url
export const uploadQuizImage = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const file = req.file;
      if (!file) {
        return next(new ErrorHandler("Please choose an image", 400));
      }
      if (!file.mimetype.startsWith("image/")) {
        return next(new ErrorHandler("Only image files are allowed", 400));
      }
      const media = await uploadMedia(file.buffer, {
        folder: "quiz",
        mimeType: file.mimetype,
      });
      res.status(201).json({ success: true, url: media.secure_url });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
