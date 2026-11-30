import { NextFunction, Request, Response } from "express";
import { invalidateLeaderboardCache } from "../services/leaderboard.service";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import QuizModel, { IQuiz } from "../models/quiz.model";
import CourseModel from "../models/course.model";
import AttemptModel, { IAttemptAnswer } from "../models/attempt.model";
import { hasActiveSubscription } from "../services/subscription.service";
import { effectiveCourseAccess } from "../services/access.service";
import { recordStudyActivity } from "../services/study.service";
import { getMockStatus, isMockClosed, mockClosedMessage } from "../utils/quizSchedule";

// start (or resume) an attempt for a quiz
export const startAttempt = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { quizId } = req.body as { quizId?: string };

      if (!quizId) {
        return next(new ErrorHandler("quizId is required", 400));
      }

      const quiz: IQuiz | null = await QuizModel.findById(quizId);

      if (!quiz || !quiz.isActive) {
        return next(new ErrorHandler("Quiz not found", 404));
      }

      const isAdmin = req.user?.role === "admin";

      // the quiz may be bought as part of a course — buying the linked course
      // (or a free linked course) unlocks it too. look up the course from the
      // quiz's own courseId OR any course that references this quiz.
      let ownsLinkedCourse = false;
      const linkedCourse = quiz.courseId
        ? await CourseModel.findById(quiz.courseId)
        : await CourseModel.findOne({ quizzes: quiz._id });
      if (linkedCourse) {
        const access = await effectiveCourseAccess(req.user, linkedCourse);
        const quizSubject = String((quiz as any).category ?? "").trim();
        ownsLinkedCourse =
          access.full ||
          Boolean(quizSubject && access.subjects.includes(quizSubject));
        if (!ownsLinkedCourse) {
          return next(
            new ErrorHandler("Buy this course to unlock this quiz", 403)
          );
        }
      }

      // premium restriction — needs an active subscription OR ownership of the
      // linked course
      if (quiz.isPremium && !isAdmin) {
        const subscribed = await hasActiveSubscription(req.user?._id);
        if (!subscribed && !ownsLinkedCourse) {
          return next(
            new ErrorHandler(
              "This quiz requires an active subscription or an enrolled course. Please subscribe or buy the linked course to continue.",
              403
            )
          );
        }
      }

      // resume the most recent unfinished attempt instead of creating a new one
      const existing = await AttemptModel.findOne({
        userId: req.user?._id,
        quizId,
        status: "in-progress",
      }).sort({ createdAt: -1 });

      // a mock runs only on its date; someone who started in time can still
      // finish across midnight, within the quiz's duration
      const mockStatus = getMockStatus(quiz);
      if (!isAdmin && isMockClosed(mockStatus)) {
        const stillRunning =
          existing &&
          new Date(existing.startedAt).getTime() + quiz.durationMinutes * 60 * 1000 > Date.now();
        if (!stillRunning) {
          return next(new ErrorHandler(mockClosedMessage(mockStatus, quiz.mockDate), 403));
        }
      }

      let attempt = existing;
      if (!attempt) {
        attempt = await AttemptModel.create({
          userId: req.user?._id,
          quizId,
          totalMarks: quiz.questions.reduce((sum, q) => sum + (q.marks || 0), 0),
        });
      }

      res.status(201).json({
        success: true,
        attempt: {
          _id: attempt._id,
          startedAt: attempt.startedAt,
        },
        quiz: {
          _id: quiz._id,
          title: quiz.title,
          durationMinutes: quiz.durationMinutes,
          negativeMarking: quiz.negativeMarking,
          questionCount: quiz.questions.length,
          questions: quiz.questions.map((q) => ({
            questionText: q.questionText,
            image: q.image ?? "",
            options: q.options,
            optionImages: q.optionImages ?? [],
            marks: q.marks,
            timePerQuestion: q.timePerQuestion,
          })),
        },
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

interface ISubmitBody {
  answers?: Array<{ questionIndex: number; selectedIndex: number | null }>;
  timeTaken?: number;
}

// submit answers — scoring always happens server side
export const submitAttempt = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const body = req.body as ISubmitBody;

      const attempt = await AttemptModel.findById(id);

      if (!attempt) {
        return next(new ErrorHandler("Attempt not found", 404));
      }

      // ownership check
      if (attempt.userId !== String(req.user?._id)) {
        return next(new ErrorHandler("You are not allowed to access this attempt", 403));
      }

      const quiz: IQuiz | null = await QuizModel.findById(attempt.quizId);

      // already submitted (double tap, timer + button, or a retry after the
      // first response was lost) — return the stored result instead of failing
      if (attempt.status === "completed") {
        return res.status(200).json({
          success: true,
          result: {
            _id: attempt._id,
            quizId: attempt.quizId,
            quizTitle: quiz?.title ?? "",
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
      }

      if (!quiz) {
        return next(new ErrorHandler("Quiz no longer available", 404));
      }

      // validate + normalize submitted answers
      const submittedMap = new Map<number, IAttemptAnswer>();
      for (const answer of body.answers ?? []) {
        const { questionIndex, selectedIndex } = answer ?? {};
        if (
          typeof questionIndex !== "number" ||
          !Number.isInteger(questionIndex) ||
          questionIndex < 0 ||
          questionIndex >= quiz.questions.length
        ) {
          return next(new ErrorHandler(`Invalid question index: ${questionIndex}`, 400));
        }
        if (
          selectedIndex !== null &&
          selectedIndex !== undefined &&
          (typeof selectedIndex !== "number" ||
            !Number.isInteger(selectedIndex) ||
            selectedIndex < 0 ||
            selectedIndex >= quiz.questions[questionIndex].options.length)
        ) {
          return next(
            new ErrorHandler(`Invalid selected option for question ${questionIndex + 1}`, 400)
          );
        }
        // ignore duplicates — first selection wins
        if (!submittedMap.has(questionIndex)) {
          submittedMap.set(questionIndex, {
            questionIndex,
            selectedIndex: selectedIndex === undefined ? null : selectedIndex,
          });
        }
      }

      // score server-side from the authoritative question data
      let score = 0;
      let correctCount = 0;
      let wrongCount = 0;
      let skippedCount = 0;
      let totalMarks = 0;

      const answers: IAttemptAnswer[] = [];
      quiz.questions.forEach((question, index) => {
        totalMarks += question.marks || 0;
        const submitted = submittedMap.get(index);
        const selectedIndex =
          submitted?.selectedIndex !== undefined && submitted?.selectedIndex !== null
            ? submitted.selectedIndex
            : null;
        answers.push({ questionIndex: index, selectedIndex });

        if (selectedIndex === null) {
          skippedCount++;
        } else if (selectedIndex === question.correctIndex) {
          score += question.marks || 0;
          correctCount++;
        } else {
          wrongCount++;
          if (quiz.negativeMarking) {
            score -= question.marks || 0;
          }
        }
      });

      const percentage =
        totalMarks > 0 ? Math.round((score / totalMarks) * 10000) / 100 : 0;

      attempt.status = "completed";
      attempt.answers = answers;
      attempt.score = score;
      attempt.totalMarks = totalMarks;
      attempt.percentage = percentage;
      attempt.correctCount = correctCount;
      attempt.wrongCount = wrongCount;
      attempt.skippedCount = skippedCount;
      attempt.timeTaken =
        typeof body.timeTaken === "number" && body.timeTaken >= 0
          ? Math.min(Math.round(body.timeTaken), 24 * 60 * 60)
          : Math.round((Date.now() - new Date(attempt.startedAt).getTime()) / 1000);
      attempt.submittedAt = new Date();

      await attempt.save();
      await invalidateLeaderboardCache();

      // count the time spent on this quiz toward today's study analytics
      await recordStudyActivity(String(req.user?._id), {
        quizSeconds: attempt.timeTaken,
      });

      res.status(200).json({
        success: true,
        result: {
          _id: attempt._id,
          quizId: attempt.quizId,
          quizTitle: quiz.title,
          score,
          totalMarks,
          percentage,
          correctCount,
          wrongCount,
          skippedCount,
          timeTaken: attempt.timeTaken,
          submittedAt: attempt.submittedAt,
        },
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// attempt detail incl. full review when completed — owner only
export const getAttemptById = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;

      const attempt = await AttemptModel.findById(id);

      if (!attempt) {
        return next(new ErrorHandler("Attempt not found", 404));
      }

      const isOwner = attempt.userId === String(req.user?._id);
      const isAdmin = req.user?.role === "admin";

      if (!isOwner && !isAdmin) {
        return next(new ErrorHandler("You are not allowed to access this attempt", 403));
      }

      const quiz = await QuizModel.findById(attempt.quizId);

      if (!quiz) {
        return next(new ErrorHandler("Quiz no longer available", 404));
      }

      const selectedByIndex = new Map<number, number | null>();
      attempt.answers.forEach((a) => selectedByIndex.set(a.questionIndex, a.selectedIndex));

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

      if (attempt.status !== "completed") {
        return res.status(200).json({ success: true, attempt: base });
      }

      // completed — include per-question review with explanations
      const review = quiz.questions.map((question, index) => {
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
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// current user's attempt history
export const getMyAttempts = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const limit = Math.min(Number(req.query.limit) || 20, 100);
      const page = Math.max(Number(req.query.page) || 1, 1);

      const query = { userId: String(req.user?._id), status: "completed" };

      const [attempts, total] = await Promise.all([
        AttemptModel.find(query)
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit),
        AttemptModel.countDocuments(query),
      ]);

      // hydrate quiz titles
      const quizIds = [...new Set(attempts.map((a) => a.quizId))];
      const quizzes = await QuizModel.find({ _id: { $in: quizIds } }).select("title category");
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
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
