import { randomUUID } from "crypto";
import { NextFunction, Request, Response } from "express";
import mongoose from "mongoose";
import { invalidateLeaderboardCache } from "../services/leaderboard.service";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import QuizModel from "../models/quiz.model";
import CourseModel from "../models/course.model";
import AttemptModel, { ACTIVE_ATTEMPT_INDEX, IAttempt, IAttemptAnswer } from "../models/attempt.model";
import { hasActiveSubscription } from "../services/subscription.service";
import { canAccessCourseQuiz, effectiveCourseAccess, refreshCourseEntitlements } from "../services/access.service";
import { recordStudyActivity, todayKey } from "../services/study.service";
import { getMockStatus, isMockClosed, mockClosedMessage } from "../utils/quizSchedule";
import { getQuizQuestions, INITIAL_QUIZ_REVISION, QUIZ_QUERY_TIMEOUT_MS } from "../utils/quizQuestions";

const SUBMIT_GRACE_MS = 15_000;
const attemptFields = "_id userId quizId status startedAt expiresAt quizRevision score totalMarks percentage correctCount wrongCount skippedCount timeTaken submittedAt";
const quizFields = "_id title type mockDate durationMinutes category examType negativeMarking isActive isPremium courseId contentRevision";

const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{24}$/i.test(value);
const requireDatabase = () => {
  if (mongoose.connection.readyState !== 1) throw new ErrorHandler("Quiz service is temporarily unavailable. Please retry.", 503);
};

const quizHandler = (operation: string, run: (req: Request, res: Response) => Promise<unknown>) =>
  CatchAsyncError(async (req: Request, res: Response, next: NextFunction) => {
    const requestId = randomUUID();
    res.set("X-Request-Id", requestId).set("Cache-Control", "private, no-store");
    res.locals.quizRequestId = requestId;
    try {
      requireDatabase();
      await run(req, res);
    } catch (error: any) {
      if (error instanceof ErrorHandler && Number(error.statusCode) < 500) return next(error);
      console.error(JSON.stringify({
        event: "quiz.request_failed", operation, requestId,
        error: error?.name, code: typeof error?.code === "number" ? error.code : undefined,
      }));
      return next(new ErrorHandler("Quiz service is temporarily unavailable. Please retry.", 503));
    }
  });

let activeIndexReady: Promise<void> | undefined;
const ensureActiveIndex = () => {
  activeIndexReady ??= (async () => {
    await AttemptModel.init();
    const indexes = await AttemptModel.collection.indexes();
    if (!indexes.some((index) => index.name === ACTIVE_ATTEMPT_INDEX && index.unique === true &&
      index.partialFilterExpression?.activeSlot === true)) {
      throw new Error("Active quiz attempt index is missing");
    }
  })().catch((error) => {
    activeIndexReady = undefined;
    throw error;
  });
  return activeIndexReady;
};

const readQuiz = async (id: string) => {
  const quiz = await QuizModel.findById(id).select(quizFields).lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);
  if (!quiz) return null;
  const { isActive = true, durationMinutes = 15, negativeMarking = false } = quiz;
  return { ...quiz, isActive, durationMinutes, negativeMarking };
};
const deadlineFor = (attempt: Pick<IAttempt, "expiresAt" | "startedAt">, minutes: number) =>
  attempt.expiresAt?.getTime() ?? attempt.startedAt.getTime() + minutes * 60_000;

const sendResult = (res: Response, attempt: Partial<IAttempt>, title: string) =>
  res.status(200).json({
    success: true,
    result: {
      _id: attempt._id,
      quizId: attempt.quizId,
      quizTitle: title,
      score: attempt.score,
      totalMarks: attempt.totalMarks,
      percentage: attempt.percentage,
      correctCount: attempt.correctCount,
      wrongCount: attempt.wrongCount,
      skippedCount: attempt.skippedCount,
      timeTaken: attempt.timeTaken,
      submittedAt: attempt.submittedAt,
    },
  });

// The partial unique index protects new attempts without modifying any legacy duplicates.
export const startAttempt = quizHandler("start", async (req, res) => {
  const { quizId: inputId, resumeAttemptId } = req.body ?? {};
  if (!validId(inputId) || (resumeAttemptId !== undefined && !validId(resumeAttemptId))) {
    throw new ErrorHandler("Invalid quiz or attempt ID", 400);
  }

  const userId = String(req.user?._id);
  const quizId = inputId.toLowerCase();
  if (resumeAttemptId) {
    const completed = await AttemptModel.findOne({ _id: resumeAttemptId, userId, quizId, status: "completed" })
      .select("_id").lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);
    if (completed) return res.json({ success: true, completedAttemptId: completed._id });
  }

  const quiz = await readQuiz(quizId);
  if (!quiz?.isActive) throw new ErrorHandler("Quiz not found", 404);
  const isAdmin = req.user?.role === "admin";
  const linkedCourses = await CourseModel.find(quiz.courseId
    ? { $or: [{ _id: quiz.courseId }, { quizzes: quiz._id }] }
    : { quizzes: quiz._id })
    .select("price subjectPrices courseData.subject").lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);
  if (linkedCourses.length) {
    const canStart = async (user: typeof req.user) => {
      for (const course of linkedCourses) {
        if (canAccessCourseQuiz(await effectiveCourseAccess(user, course), quiz.category)) return true;
      }
      return false;
    };
    if (!(await canStart(req.user)) && !(await canStart(await refreshCourseEntitlements(req.user)))) {
      throw new ErrorHandler("Buy this course to unlock this quiz", 403);
    }
  } else if (quiz.isPremium && !isAdmin && !(await hasActiveSubscription(userId))) {
    throw new ErrorHandler("This quiz requires an active subscription or an enrolled course. Please subscribe or buy the linked course to continue.", 403);
  }

  const revision = quiz.contentRevision ?? INITIAL_QUIZ_REVISION;
  const query = { userId, quizId, status: "in-progress" as const };
  let attempt = await AttemptModel.findOne(query).sort({ createdAt: -1 }).select(attemptFields).lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);
  const now = Date.now();
  const mockStatus = getMockStatus(quiz);
  const deadline = attempt ? deadlineFor(attempt, quiz.durationMinutes) : 0;
  const revisionMatches = !attempt?.quizRevision || attempt.quizRevision === revision;
  if (!isAdmin && isMockClosed(mockStatus) && (!attempt || now >= deadline || !revisionMatches)) {
    throw new ErrorHandler(mockClosedMessage(mockStatus, quiz.mockDate), 403);
  }

  const content = await getQuizQuestions(quizId, revision);
  if (attempt && (!revisionMatches || now > deadline + SUBMIT_GRACE_MS)) {
    await AttemptModel.updateOne(
      { _id: attempt._id, status: "in-progress" },
      { $set: { status: "expired" }, $unset: { activeSlot: "" } },
    ).maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);
    attempt = null;
  }

  if (!attempt) {
    await ensureActiveIndex();
    const startedAt = new Date();
    const insert = {
      quizRevision: revision,
      totalMarks: content.totalMarks,
      startedAt, createdAt: startedAt, updatedAt: startedAt,
      expiresAt: new Date(startedAt.getTime() + quiz.durationMinutes * 60_000),
    };
    const active = { ...query, activeSlot: true };
    try {
      attempt = await AttemptModel.findOneAndUpdate(active, { $setOnInsert: insert }, {
        new: true, upsert: true, timestamps: false,
      }).select(attemptFields).lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);
    } catch (error: any) {
      if (error.code !== 11000) throw error;
      attempt = await AttemptModel.findOne(active).select(attemptFields).lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);
    }
    if (!attempt) throw new ErrorHandler("This attempt changed. Please open the quiz again.", 409);
    if (attempt.quizRevision !== revision) throw new ErrorHandler("This quiz changed. Please open it again.", 409);
  }

  const expiresAt = deadlineFor(attempt, quiz.durationMinutes);
  res.status(201).json({
    success: true,
    attempt: {
      _id: attempt._id,
      startedAt: attempt.startedAt,
      expiresAt: new Date(expiresAt),
      timeRemaining: Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000)),
    },
    quiz: {
      _id: quiz._id,
      title: quiz.title,
      durationMinutes: quiz.durationMinutes,
      negativeMarking: quiz.negativeMarking,
      questionCount: content.publicQuestions.length,
      questions: content.publicQuestions,
    },
  });
});

// The attempt is the answer and result record. The first valid write wins;
// all concurrent or retried completions return that same stored result.
export const submitAttempt = quizHandler("submit", async (req, res) => {
  const receivedAt = new Date();
  const { id } = req.params;
  if (!validId(id)) throw new ErrorHandler("Attempt not found", 404);
  const userId = String(req.user?._id);
  const attempt = await AttemptModel.findById(id).select(attemptFields).lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);
  if (!attempt) throw new ErrorHandler("Attempt not found", 404);
  if (attempt.userId !== userId) throw new ErrorHandler("You are not allowed to access this attempt", 403);

  if (attempt.status === "completed") {
    const quiz = await QuizModel.findById(attempt.quizId).select("title").lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);
    return sendResult(res, attempt, quiz?.title ?? "");
  }

  const quiz = await readQuiz(attempt.quizId);
  if (!quiz?.isActive) throw new ErrorHandler("This quiz is no longer available", 404);
  const deadline = deadlineFor(attempt, quiz.durationMinutes);
  if (attempt.status !== "in-progress" || receivedAt.getTime() > deadline + SUBMIT_GRACE_MS) {
    throw new ErrorHandler("This attempt expired. Return to the quiz details to start again.", 409);
  }
  const revision = quiz.contentRevision ?? INITIAL_QUIZ_REVISION;
  if (attempt.quizRevision && attempt.quizRevision !== revision) {
    throw new ErrorHandler("The quiz questions changed. Return to the quiz details to start again.", 409);
  }
  const { questions, totalMarks } = await getQuizQuestions(attempt.quizId, revision);

  const input = req.body?.answers ?? [];
  if (!Array.isArray(input) || input.length > Math.max(32, questions.length * 2)) {
    throw new ErrorHandler("Invalid answers list", 400);
  }
  const selections = new Map<number, number | null>();
  for (const answer of input) {
    const { questionIndex, selectedIndex = null } = answer ?? {};
    if (!Number.isInteger(questionIndex) || questionIndex < 0 || questionIndex >= questions.length) {
      throw new ErrorHandler("Invalid question index", 400);
    }
    if (selectedIndex !== null &&
      (!Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= questions[questionIndex].options.length)) {
      throw new ErrorHandler("Invalid selected option", 400);
    }
    if (!selections.has(questionIndex)) selections.set(questionIndex, selectedIndex);
  }

  let score = 0;
  let correctCount = 0;
  let wrongCount = 0;
  let skippedCount = 0;
  const answers: IAttemptAnswer[] = questions.map((question, questionIndex) => {
    const selectedIndex = selections.get(questionIndex) ?? null;
    if (selectedIndex === null) {
      skippedCount++;
    } else if (selectedIndex === question.correctIndex) {
      score += question.marks || 0;
      correctCount++;
    } else {
      wrongCount++;
      if (quiz.negativeMarking) score -= question.marks || 0;
    }
    return { questionIndex, selectedIndex };
  });

  const timeTaken = Math.max(0, Math.round((Math.min(receivedAt.getTime(), deadline) - attempt.startedAt.getTime()) / 1000));
  const completed = await AttemptModel.findOneAndUpdate(
    { _id: id, userId, status: "in-progress" },
    {
      $set: {
        status: "completed", answers, score, totalMarks,
        percentage: totalMarks > 0 ? Math.round((score / totalMarks) * 10000) / 100 : 0,
        correctCount, wrongCount, skippedCount, timeTaken, submittedAt: receivedAt,
        quizRevision: revision,
      },
      $unset: { activeSlot: "" },
    },
    { new: true },
  ).select(attemptFields).lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);

  if (!completed) {
    const winner = await AttemptModel.findOne({ _id: id, userId, status: "completed" })
      .select(attemptFields).lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);
    if (!winner) throw new ErrorHandler("This attempt is no longer accepting answers.", 409);
    return sendResult(res, winner, quiz.title);
  }

  sendResult(res, completed, quiz.title);
  // These secondary updates never change the saved result or run on replay.
  void invalidateLeaderboardCache();
  void recordStudyActivity(userId, { quizSeconds: timeTaken }, todayKey()).catch((error) => {
    console.error(JSON.stringify({
      event: "quiz.study_activity_failed", requestId: res.locals.quizRequestId, error: error?.name,
    }));
  });
});

// attempt detail incl. full review when completed — owner only
export const getAttemptById = quizHandler("result", async (req, res) => {
  const { id } = req.params;
  if (!validId(id)) throw new ErrorHandler("Attempt not found", 404);
  const summary = req.query.summary === "true";
  const attempt = await AttemptModel.findById(id)
    .select(summary ? attemptFields : `${attemptFields} answers`).lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);

  if (!attempt) {
    throw new ErrorHandler("Attempt not found", 404);
  }

  const isOwner = attempt.userId === String(req.user?._id);
  const isAdmin = req.user?.role === "admin";

  if (!isOwner && !isAdmin) {
    throw new ErrorHandler("You are not allowed to access this attempt", 403);
  }

  const quiz = await readQuiz(attempt.quizId);

  if (!quiz) {
    throw new ErrorHandler("Quiz no longer available", 404);
  }

  const base = {
    _id: attempt._id,
    userId: attempt.userId,
    status: attempt.status,
    score: attempt.score,
    totalMarks: attempt.totalMarks,
    percentage: attempt.percentage,
    correctCount: attempt.correctCount,
    wrongCount: attempt.wrongCount,
    skippedCount: attempt.skippedCount,
    timeTaken: attempt.timeTaken,
    startedAt: attempt.startedAt,
    submittedAt: attempt.submittedAt,
    quiz: {
      _id: quiz._id,
      title: quiz.title,
      category: quiz.category,
      examType: quiz.examType,
    },
  };

  if (summary || attempt.status !== "completed") {
    return res.status(200).json({ success: true, attempt: base });
  }

  // completed — include per-question review with explanations
  const revision = quiz.contentRevision ?? INITIAL_QUIZ_REVISION;
  if (attempt.quizRevision && attempt.quizRevision !== revision) {
    return res.json({ success: true, attempt: { ...base, reviewUnavailable: true } });
  }
  const selectedByIndex = new Map(attempt.answers?.map((a) => [a.questionIndex, a.selectedIndex]));
  const { questions } = await getQuizQuestions(attempt.quizId, revision);
  const review = questions.map((question, index) => {
    const selectedIndex = selectedByIndex.get(index) ?? null;
    return {
      questionIndex: index,
      questionText: question.questionText,
      image: question.image ?? "",
      options: question.options,
      optionImages: question.optionImages ?? [],
      selectedIndex,
      correctIndex: question.correctIndex,
      explanation: question.explanation ?? "",
      isCorrect: selectedIndex !== null && selectedIndex === question.correctIndex,
    };
  });

  res.status(200).json({
    success: true,
    attempt: { ...base, review },
  });
});

// current user's attempt history
export const getMyAttempts = quizHandler("history", async (req, res) => {
  const boundedInt = (value: unknown, fallback: number, max: number) => {
    const number = typeof value === "string" ? Number(value) : NaN;
    return Number.isSafeInteger(number) && number > 0 ? Math.min(number, max) : fallback;
  };
  const limit = boundedInt(req.query.limit, 20, 100);
  const page = boundedInt(req.query.page, 1, 1000);

  const query = { userId: String(req.user?._id), status: "completed" };

  const [attempts, total] = await Promise.all([
    AttemptModel.find(query)
      .select(attemptFields).lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    AttemptModel.countDocuments(query).maxTimeMS(QUIZ_QUERY_TIMEOUT_MS),
  ]);

  // hydrate quiz titles
  const quizIds = [...new Set(attempts.map((a) => a.quizId))];
  const quizzes = await QuizModel.find({ _id: { $in: quizIds } }).select("title category").lean().maxTimeMS(QUIZ_QUERY_TIMEOUT_MS);
  const quizMap = new Map(quizzes.map((q) => [String(q._id), q]));

  res.status(200).json({
    success: true,
    attempts: attempts.map((a) => {
      const quiz = quizMap.get(a.quizId);
      return {
        _id: a._id,
        quizId: a.quizId,
        quizTitle: quiz?.title ?? "Deleted quiz",
        category: quiz?.category ?? "",
        score: a.score,
        totalMarks: a.totalMarks,
        percentage: a.percentage,
        correctCount: a.correctCount,
        wrongCount: a.wrongCount,
        skippedCount: a.skippedCount,
        timeTaken: a.timeTaken,
        submittedAt: a.submittedAt,
      };
    }),
    total,
    page,
    totalPages: Math.ceil(total / limit),
  });
});
