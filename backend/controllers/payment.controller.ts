require("dotenv").config();
import { NextFunction, Request, Response } from "express";
import { uploadMedia, deleteMedia } from "../utils/media";
import mongoose from "mongoose";
import ErrorHandler from "../utils/ErrorHandler";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import PaymentMethodModel from "../models/paymentMethod.model";
import PaymentModel, { IPayment } from "../models/payment.model";
import CourseModel from "../models/course.model";
import PlanModel from "../models/plan.model";
import SubscriptionModel from "../models/subscription.model";
import userModel from "../models/user.model";
import NotificationModel from "../models/notification.Model";
import { redis } from "../utils/redis";
import {
  getCourseAccess,
  grantSubjectToUser,
  grantCourseToUser,
  activeCourseEntry,
  ownedSubjectNames,
  payableCoursePrice,
} from "../services/course.service";

const isValidId = (id: string) => mongoose.Types.ObjectId.isValid(id);

// mobile clients may send a double-prefixed or unprefixed base64 payload —
// normalize to a single, valid data URL so the media API never sees garbage
function normalizeProofImage(input: string): string {
  const matches = input.match(/base64,([A-Za-z0-9+/=]+)/g);
  if (matches && matches.length > 0) {
    // use the raw base64 after the LAST "base64," marker (handles double prefixes)
    const last = matches[matches.length - 1];
    return `data:image/jpeg;base64,${last.slice("base64,".length)}`;
  }
  // no marker at all — assume bare base64
  return `data:image/jpeg;base64,${input}`;
}

async function uploadImage(image: string, folder: string) {
  const result = await uploadMedia(normalizeProofImage(image), { folder });
  return { public_id: result.public_id, url: result.secure_url };
}

// ---------------------------------------------------------------------------
// Admin — payment method (QR) management
// ---------------------------------------------------------------------------

export const createPaymentMethod = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { name, accountName, accountNumber, instructions, qrImage } =
        req.body as {
          name?: string;
          accountName?: string;
          accountNumber?: string;
          instructions?: string;
          qrImage?: string;
        };

      if (!name || !qrImage) {
        return next(new ErrorHandler("Payment name and QR image are required", 400));
      }

      const uploaded = await uploadImage(qrImage, "payment-qr");

      const paymentMethod = await PaymentMethodModel.create({
        name,
        accountName,
        accountNumber,
        instructions,
        qrImage: uploaded,
      });

      res.status(201).json({ success: true, paymentMethod });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

export const getAdminPaymentMethods = CatchAsyncError(
  async (_req: Request, res: Response, _next: NextFunction) => {
    const paymentMethods = await PaymentMethodModel.find().sort({
      createdAt: -1,
    });
    res.status(200).json({ success: true, paymentMethods });
  }
);

// public — users only ever see active methods
export const getActivePaymentMethods = CatchAsyncError(
  async (_req: Request, res: Response, _next: NextFunction) => {
    const paymentMethods = await PaymentMethodModel.find({
      isActive: true,
    }).sort({ createdAt: -1 });
    res.status(200).json({ success: true, paymentMethods });
  }
);

export const updatePaymentMethod = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const method = await PaymentMethodModel.findById(req.params.id);
      if (!method) {
        return next(new ErrorHandler("Payment method not found", 404));
      }

      const { name, accountName, accountNumber, instructions, isActive, qrImage } =
        req.body as {
          name?: string;
          accountName?: string;
          accountNumber?: string;
          instructions?: string;
          isActive?: boolean;
          qrImage?: string;
        };

      if (name !== undefined) method.name = name;
      if (accountName !== undefined) method.accountName = accountName;
      if (accountNumber !== undefined) method.accountNumber = accountNumber;
      if (instructions !== undefined) method.instructions = instructions;
      if (typeof isActive === "boolean") method.isActive = isActive;

      if (qrImage) {
        // replace the stored QR image
        if (method.qrImage?.public_id) {
          await deleteMedia(method.qrImage.public_id);
        }
        method.qrImage = await uploadImage(qrImage, "payment-qr");
      }

      await method.save();
      res.status(200).json({ success: true, paymentMethod: method });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

export const deletePaymentMethod = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const method = await PaymentMethodModel.findById(req.params.id);
      if (!method) {
        return next(new ErrorHandler("Payment method not found", 404));
      }
      if (method.qrImage?.public_id) {
        await deleteMedia(method.qrImage.public_id);
      }
      await method.deleteOne();
      res
        .status(200)
        .json({ success: true, message: "Payment method deleted" });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// ---------------------------------------------------------------------------
// User — QR payment submission & history
// ---------------------------------------------------------------------------

// subjects named in a request: "Biology", ["Biology","Physics"] → unique list
function parseSubjects(input: unknown): string[] {
  const list = Array.isArray(input) ? input : input === undefined ? [] : [input];
  return Array.from(
    new Set(
      list
        .filter((x) => typeof x === "string")
        .map((x) => (x as string).trim())
        .filter(Boolean)
    )
  );
}

// subjects covered by a payment (new `subjects` list or legacy `subject`)
export function paymentSubjectList(p: any): string[] {
  if (Array.isArray(p?.subjects) && p.subjects.length) return p.subjects;
  return p?.subject ? [p.subject] : [];
}

// purchase state for a whole course (no subjects) or a set of its subjects.
// A pending full-course payment blocks everything; a pending subject payment
// blocks buying that same subject again.
async function courseAccessState(
  userId: string,
  courseId: string,
  subjects: string[] = []
) {
  const [course, user, pendings] = await Promise.all([
    CourseModel.findById(courseId),
    userModel.findById(userId).select("courses subjects role"),
    PaymentModel.find({ userId, courseId, status: "PENDING" }),
  ]);
  const wanted = new Set(subjects);
  const pendingPayment =
    pendings.find((p) => {
      const covered = paymentSubjectList(p);
      if (covered.length === 0) return true; // full course pending
      return subjects.length > 0 && covered.some((s) => wanted.has(s));
    }) ?? null;

  const ownsCourse = !!user && Boolean(activeCourseEntry(user, String(courseId)));
  const ownedNames = user ? ownedSubjectNames(user, courseId) : new Set<string>();
  const owned =
    ownsCourse ||
    (subjects.length > 0 && subjects.every((s) => ownedNames.has(s)));
  return { course, user, owned, pendingPayment, pendings };
}

// price + display name for the whole course, or for the chosen subjects
// (subjects already owned are skipped, never charged twice)
function resolveCoursePurchase(course: any, user: any, subjects: string[] = []) {
  if (subjects.length === 0) {
    return {
      price: payableCoursePrice(user, course),
      itemName: course.name,
      subjects: [] as string[],
    };
  }
  const prices = new Map<string, number>(
    (course.subjectPrices ?? []).map((p: any) => [p.subject, Number(p.price) || 0])
  );
  if (subjects.some((s) => !prices.has(s))) return null;
  const owned = user ? ownedSubjectNames(user, String(course._id)) : new Set();
  const toBuy = subjects.filter((s) => !owned.has(s));
  const sum = toBuy.reduce((total, s) => total + (prices.get(s) ?? 0), 0);
  return {
    // picking every remaining subject never costs more than the full course
    price: Math.min(sum, payableCoursePrice(user, course)),
    itemName: `${course.name} — ${toBuy.join(", ")}`,
    subjects: toBuy,
  };
}

// currently-active subscription for a user (mirrors the legacy flow)
async function getActiveSubscription(userId: string) {
  return SubscriptionModel.findOne({
    userId,
    status: "active",
    endDate: { $gt: new Date() },
  }).sort({ endDate: -1 });
}

export const submitPayment = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = String(req.user?._id);
      const {
        type = "COURSE",
        courseId,
        subject: rawSubject,
        subjects: rawSubjects,
        planId,
        methodId,
        amount,
        transactionCode,
        proof,
      } = req.body as {
        type?: "COURSE" | "PLAN";
        courseId?: string;
        subject?: string;
        subjects?: string[];
        planId?: string;
        methodId?: string;
        amount?: number;
        transactionCode?: string;
        proof?: string;
      };
      // one or several subjects of the course; none = the whole course
      const requestedSubjects =
        type === "PLAN" ? [] : parseSubjects(rawSubjects ?? rawSubject);
      let subjects: string[] = requestedSubjects;
      const isSubjectBuy = requestedSubjects.length > 0;
      if (isSubjectBuy && process.env.ALLOW_SUBJECT_PURCHASE !== "true") {
        return next(
          new ErrorHandler(
            "Subjects are sold only as part of a batch. Buy the batch to unlock all its subjects.",
            400
          )
        );
      }

      if (!methodId || !transactionCode?.trim()) {
        return next(
          new ErrorHandler("Course/plan, payment method and transaction code are required", 400)
        );
      }
      if (type === "PLAN" && !planId) {
        return next(new ErrorHandler("Plan is required", 400));
      }
      if (type !== "PLAN" && !courseId) {
        return next(new ErrorHandler("Course is required", 400));
      }
      if (
        (type === "PLAN" && !isValidId(planId as string)) ||
        (type !== "PLAN" && !isValidId(courseId as string)) ||
        !isValidId(methodId)
      ) {
        return next(new ErrorHandler("Invalid identifiers", 400));
      }

      const txnCode = transactionCode.trim();
      if (txnCode.length < 4 || txnCode.length > 64) {
        return next(new ErrorHandler("Transaction code must be 4-64 characters", 400));
      }

      const existingCode = await PaymentModel.findOne({
        transactionCode: txnCode,
      });
      if (existingCode) {
        return next(
          new ErrorHandler("This transaction code has already been submitted", 409)
        );
      }

      // resolve the purchasable item + duplicate-pending guard per type
      let price: number = 0;
      let itemName: string = "";
      let alreadyActive = false;
      let pendingPayment: IPayment | null = null;

      if (type === "PLAN") {
        const plan = await PlanModel.findById(planId);
        if (!plan || !plan.isActive) {
          return next(new ErrorHandler("Plan not found or unavailable", 404));
        }
        price = Number(plan.price);
        itemName = plan.name;
        alreadyActive = Boolean(
          await getActiveSubscription(userId).then(
            (sub) =>
              sub && String(sub.planId) === String(planId) ? sub : null
          )
        );
        pendingPayment = (await PaymentModel.findOne({
          userId,
          planId,
          type: "PLAN",
          status: "PENDING",
        })) ?? null;
      } else {
        const state = await courseAccessState(userId, courseId as string, requestedSubjects);
        if (!state.course) {
          return next(new ErrorHandler("Course not found", 404));
        }
        const purchase = resolveCoursePurchase(state.course, state.user, requestedSubjects);
        if (!purchase) {
          return next(
            new ErrorHandler("A selected subject is not sold separately", 400)
          );
        }
        if (!state.owned && purchase.price <= 0) {
          return next(
            new ErrorHandler(
              isSubjectBuy
                ? "The selected subjects are free"
                : "Nothing left to pay for this course",
              400
            )
          );
        }
        price = purchase.price;
        itemName = purchase.itemName;
        subjects = purchase.subjects;
        alreadyActive = state.owned;
        pendingPayment = state.pendingPayment;
      }

      if (alreadyActive) {
        return next(
          new ErrorHandler(
            type === "PLAN"
              ? "You already have an active subscription for this plan"
              : isSubjectBuy
                ? "You already own the selected subjects"
                : "You already own this course",
            400
          )
        );
      }
      if (pendingPayment) {
        return next(
          new ErrorHandler(
            `A payment for this ${type === "PLAN" ? "plan" : isSubjectBuy ? "subject (or its course)" : "course"} is already pending verification`,
            400
          )
        );
      }
      if (!proof) {
        return next(new ErrorHandler("Payment proof screenshot is required", 400));
      }

      const paidAmount = Number(amount);
      if (!paidAmount || Number.isNaN(paidAmount) || paidAmount <= 0) {
        return next(new ErrorHandler("Please enter a valid paid amount", 400));
      }
      if (paidAmount < price) {
        return next(
          new ErrorHandler(
            `Paid amount must be at least the ${type === "PLAN" ? "plan" : isSubjectBuy ? "selected subjects'" : "course"} price (Rs. ${price})`,
            400
          )
        );
      }

      const method = await PaymentMethodModel.findById(methodId);
      if (!method || !method.isActive) {
        return next(new ErrorHandler("Payment method is not available", 400));
      }

      const uploadedProof = await uploadImage(proof, "payment-proofs");

      const payment = await PaymentModel.create({
        userId,
        type,
        ...(type === "PLAN"
          ? { planId }
          : { courseId, ...(subjects.length ? { subjects } : {}) }),
        methodId,
        amount: paidAmount,
        transactionCode: txnCode,
        proof: uploadedProof,
        status: "PENDING",
      });

      NotificationModel.create({
        title: "Payment submitted",
        message: `Payment for "${itemName}" submitted successfully. Waiting for admin verification.`,
        status: "unread",
        userId,
      }).catch(() => undefined);

      res.status(201).json({
        success: true,
        message: "Payment submitted successfully",
        payment: {
          _id: payment._id,
          status: payment.status,
          amount: payment.amount,
          transactionCode: payment.transactionCode,
        },
      });
    } catch (error: any) {
      // duplicate key race on the unique transaction code index
      if (error?.code === 11000) {
        return next(
          new ErrorHandler("This transaction code has already been submitted", 409)
        );
      }
      // surface the nested message if the upload rejected with a plain object
      const message: string =
        error?.message ?? error?.error?.message ?? "Payment proof upload failed";
      return next(new ErrorHandler(message, 500));
    }
  }
);

export const getMyPayments = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payments = await PaymentModel.find({
        userId: String(req.user?._id),
      })
        .sort({ createdAt: -1 })
        .lean();

      // enrich with course/plan + method names without N+1 heavy queries
      const courseIds = [...new Set(payments.map((p) => p.courseId).filter(Boolean))];
      const planIds = [...new Set(payments.map((p) => p.planId).filter(Boolean))];
      const methodIds = [...new Set(payments.map((p) => p.methodId))];
      const [courses, plans, methods] = await Promise.all([
        CourseModel.find({ _id: { $in: courseIds } }).select("name price"),
        PlanModel.find({ _id: { $in: planIds } }).select("name price"),
        PaymentMethodModel.find({ _id: { $in: methodIds } }).select("name"),
      ]);
      const courseMap = new Map(courses.map((c: any) => [String(c._id), c]));
      const planMap = new Map(plans.map((p: any) => [String(p._id), p]));
      const methodMap = new Map(methods.map((m: any) => [String(m._id), m]));

      const enriched = payments.map((p) => ({
        ...p,
        courseName:
          (p.courseId && courseMap.get(p.courseId)
            ? `${courseMap.get(p.courseId)?.name}${paymentSubjectList(p).length ? ` — ${paymentSubjectList(p).join(", ")}` : ""}`
            : undefined) ??
          (p.planId ? planMap.get(p.planId)?.name : undefined) ??
          "Item removed",
        methodName: methodMap.get(p.methodId)?.name ?? "Removed method",
      }));

      res.status(200).json({ success: true, payments: enriched });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

export const getMyPayment = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payment = await PaymentModel.findOne({
        _id: req.params.id,
        userId: String(req.user?._id),
      });
      if (!payment) {
        return next(new ErrorHandler("Payment not found", 404));
      }
      res.status(200).json({ success: true, payment });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// per-course payment state for the buy flow / access gating UIs. With
// `?subject=` the status is for that subject; the response always carries the
// per-subject breakdown so clients can render "buy subject" options.
export const getCoursePaymentStatus = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const courseId = req.params.courseId;
      if (!isValidId(courseId)) {
        return next(new ErrorHandler("Invalid course id", 400));
      }
      // ?subject=A&subject=B → status/price for those subjects together
      const requested = parseSubjects(req.query.subject);
      const userId = String(req.user?._id);

      const { course, user, owned, pendingPayment, pendings } =
        await courseAccessState(userId, courseId, requested);
      if (!course) {
        return next(new ErrorHandler("Course not found", 404));
      }

      let latestRejected: IPayment | null = null;
      if (!owned && !pendingPayment) {
        const rejected = await PaymentModel.find({
          userId,
          courseId,
          status: "REJECTED",
        })
          .sort({ updatedAt: -1 })
          .limit(20);
        latestRejected =
          rejected.find((p) => {
            const covered = paymentSubjectList(p);
            return requested.length
              ? covered.some((s) => requested.includes(s))
              : covered.length === 0;
          }) ?? null;
      }

      let status: "OWNED" | "PENDING" | "REJECTED" | "AVAILABLE";
      if (owned) status = "OWNED";
      else if (pendingPayment) status = "PENDING";
      else if (latestRejected) status = "REJECTED";
      else status = "AVAILABLE";

      // per-subject breakdown
      const access = getCourseAccess(user, course);
      const unlocked = new Set(access.subjects);
      const pendingSet = new Set(pendings.flatMap((p) => paymentSubjectList(p)));
      const fullPending = pendings.some((p) => paymentSubjectList(p).length === 0);
      const subjects = (course.subjectPrices ?? []).map((p: any) => ({
        subject: p.subject,
        price: p.price,
        estimatedPrice: p.estimatedPrice,
        status:
          access.full || unlocked.has(p.subject)
            ? "OWNED"
            : fullPending || pendingSet.has(p.subject)
              ? "PENDING"
              : "AVAILABLE",
      }));

      const purchase = resolveCoursePurchase(course, user, requested);

      res.status(200).json({
        success: true,
        status,
        // amount the user has to pay for the requested target
        coursePrice: purchase?.price ?? course.price,
        fullPrice: course.price,
        payableCoursePrice: payableCoursePrice(user, course),
        fullAccess: access.full,
        ownedSubjects: access.subjects,
        subjects,
        rejectionReason: latestRejected?.rejectionReason,
        rejectedPaymentId: latestRejected?._id,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// per-plan (quiz subscription) payment state for the buy flow
export const getPlanPaymentStatus = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const planId = req.params.planId;
      if (!isValidId(planId)) {
        return next(new ErrorHandler("Invalid plan id", 400));
      }
      const plan = await PlanModel.findById(planId);
      if (!plan) {
        return next(new ErrorHandler("Plan not found", 404));
      }

      const userId = String(req.user?._id);
      const active = await getActiveSubscription(userId);
      const pendingPayment = await PaymentModel.findOne({
        userId,
        planId,
        type: "PLAN",
        status: "PENDING",
      });

      let latestRejected: IPayment | null = null;
      if (!active && !pendingPayment) {
        latestRejected = await PaymentModel.findOne({
          userId,
          planId,
          type: "PLAN",
          status: "REJECTED",
        }).sort({ updatedAt: -1 });
      }

      let status: "OWNED" | "PENDING" | "REJECTED" | "AVAILABLE";
      if (active && String(active.planId) === String(planId)) status = "OWNED";
      else if (pendingPayment) status = "PENDING";
      else if (latestRejected) status = "REJECTED";
      else status = "AVAILABLE";

      res.status(200).json({
        success: true,
        status,
        planPrice: plan.price,
        hasActiveSubscription: Boolean(active),
        activePlanName: active?.planName,
        rejectionReason: latestRejected?.rejectionReason,
        rejectedPaymentId: latestRejected?._id,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// ---------------------------------------------------------------------------
// Admin — verification dashboard
// ---------------------------------------------------------------------------

export const getAdminPayments = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const {
        status,
        q,
        from,
        to,
      } = req.query as {
        status?: string;
        q?: string;
        from?: string;
        to?: string;
      };
      const requestedPage = Number(req.query.page);
      const pageSize = 10;

      const filter: Record<string, unknown> = {};
      if (status && ["PENDING", "APPROVED", "REJECTED"].includes(status)) {
        filter.status = status;
      }
      if (from || to) {
        filter.createdAt = {} as any;
        if (from) (filter.createdAt as any).$gte = new Date(from);
        if (to) {
          const end = new Date(to);
          end.setHours(23, 59, 59, 999);
          (filter.createdAt as any).$lte = end;
        }
      }
      if (q?.trim()) {
        const term = q.trim();
        // search by transaction code, or by user/course/plan names via lookup ids
        const [users, courses, plans] = await Promise.all([
          userModel
            .find({ name: { $regex: term, $options: "i" } })
            .select("_id"),
          CourseModel.find({ name: { $regex: term, $options: "i" } }).select(
            "_id"
          ),
          PlanModel.find({ name: { $regex: term, $options: "i" } }).select(
            "_id"
          ),
        ]);
        filter.$or = [
          { transactionCode: { $regex: term, $options: "i" } },
          { userId: { $in: users.map((u) => String(u._id)) } },
          { courseId: { $in: courses.map((c) => String(c._id)) } },
          { planId: { $in: plans.map((p) => String(p._id)) } },
        ];
      }

      const total = await PaymentModel.countDocuments(filter);
      const totalPages = Math.max(1, Math.ceil(total / pageSize));
      const page =
        Number.isSafeInteger(requestedPage) && requestedPage > 0
          ? Math.min(requestedPage, totalPages)
          : 1;
      const payments = await PaymentModel.find(filter)
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * pageSize)
        .limit(pageSize)
        .lean();

      const courseIds = [...new Set(payments.map((p) => p.courseId).filter(Boolean))];
      const planIds = [...new Set(payments.map((p) => p.planId).filter(Boolean))];
      const methodIds = [...new Set(payments.map((p) => p.methodId))];
      const userIds = [...new Set(payments.map((p) => p.userId))];
      const [courses, plans, methods, users] = await Promise.all([
        CourseModel.find({ _id: { $in: courseIds } }).select("name price thumbnail.url"),
        PlanModel.find({ _id: { $in: planIds } }).select("name price"),
        PaymentMethodModel.find({ _id: { $in: methodIds } }).select("name"),
        userModel.find({ _id: { $in: userIds } }).select("name email"),
      ]);
      const courseMap = new Map(courses.map((c: any) => [String(c._id), c.name]));
      const coursePriceMap = new Map(courses.map((c: any) => [String(c._id), c.price]));
      const courseThumbMap = new Map(courses.map((c: any) => [String(c._id), c.thumbnail?.url]));
      const planMap = new Map(plans.map((p: any) => [String(p._id), p.name]));
      const planPriceMap = new Map(plans.map((p: any) => [String(p._id), (p as any).price]));
      const methodMap = new Map(methods.map((m: any) => [String(m._id), m.name]));
      const userMap = new Map(
        users.map((u: any) => [String(u._id), { name: u.name, email: u.email }])
      );

      const enriched = payments.map((p) => ({
        ...p,
        courseName:
          (p.courseId && courseMap.get(p.courseId)
            ? `${courseMap.get(p.courseId)}${paymentSubjectList(p).length ? ` — ${paymentSubjectList(p).join(", ")}` : ""}`
            : undefined) ??
          (p.planId ? planMap.get(p.planId) : undefined) ??
          "Item removed",
        // what the payment is for, so the admin can check it before approving
        itemType: p.type === "PLAN" ? "PLAN" : "COURSE",
        itemName:
          (p.courseId ? courseMap.get(p.courseId) : undefined) ??
          (p.planId ? planMap.get(p.planId) : undefined) ??
          "Item removed",
        itemPrice:
          (p.courseId ? coursePriceMap.get(p.courseId) : undefined) ??
          (p.planId ? planPriceMap.get(p.planId) : undefined) ??
          null,
        itemThumbnail: p.courseId ? courseThumbMap.get(p.courseId) ?? null : null,
        itemSubjects: paymentSubjectList(p),
        methodName: methodMap.get(p.methodId) ?? "Removed method",
        userName: userMap.get(p.userId)?.name ?? "Unknown user",
        userEmail: userMap.get(p.userId)?.email ?? "",
      }));

      // revenue counts APPROVED payments only
      const stats = await PaymentModel.aggregate<{
        _id: string | null;
        count: number;
        total: number;
      }>([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
            total: { $sum: "$amount" },
          },
        },
      ]);

      const byStatus = new Map(stats.map((s) => [String(s._id), s]));
      res.status(200).json({
        success: true,
        payments: enriched,
        pagination: {
          page,
          pageSize,
          total,
          totalPages,
        },
        stats: {
          pendingCount: byStatus.get("PENDING")?.count ?? 0,
          approvedCount: byStatus.get("APPROVED")?.count ?? 0,
          rejectedCount: byStatus.get("REJECTED")?.count ?? 0,
          totalRevenue: byStatus.get("APPROVED")?.total ?? 0,
        },
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

export const approvePayment = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const payment = await PaymentModel.findById(req.params.id);
      if (!payment) {
        return next(new ErrorHandler("Payment not found", 404));
      }
      if (payment.status !== "PENDING") {
        return next(
          new ErrorHandler(`Payment is already ${payment.status}`, 400)
        );
      }

      payment.status = "APPROVED";
      payment.verifiedBy = String(req.user?._id);
      payment.verifiedAt = new Date();
      await payment.save();

      if (payment.type === "PLAN") {
        // activate the quiz subscription exactly like the legacy flow
        const plan = await PlanModel.findById(payment.planId);
        const user = await userModel.findById(payment.userId);

        if (!plan) {
          return next(new ErrorHandler("Plan for this payment no longer exists", 404));
        }

        let endDate = new Date(
          Date.now() + plan.durationDays * 24 * 60 * 60 * 1000
        );
        if (user) {
          const active = await getActiveSubscription(String(user._id));
          // renewing early extends from the current expiry
          const base =
            active && active.endDate > new Date()
              ? new Date(active.endDate)
              : new Date();
          endDate = new Date(base.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);
        }

        await SubscriptionModel.create({
          userId: payment.userId,
          planId: plan._id,
          planName: plan.name,
          price: Number(plan.price),
          status: "active",
          startDate: new Date(),
          endDate,
          payment_info: { provider: "qr-manual", transactionCode: payment.transactionCode },
        });

        NotificationModel.create({
          title: "Subscription activated",
          message: `Your ${plan.name} subscription is active until ${endDate.toDateString()}.`,
          status: "unread",
          userId: payment.userId,
        }).catch(() => undefined);

        return res
          .status(200)
          .json({ success: true, message: "Payment approved successfully" });
      }

      // COURSE type → activate enrollment exactly like the order flow does
      const user = await userModel.findById(payment.userId);
      const course = await CourseModel.findById(payment.courseId);

      const boughtSubjects = paymentSubjectList(payment);
      if (user && course && boughtSubjects.length) {
        // unlock each subject; owning every paid subject unlocks the course
        let courseUnlocked = false;
        for (const name of boughtSubjects) {
          if (grantSubjectToUser(user, course, name).courseUnlocked) {
            courseUnlocked = true;
          }
        }
        await user.save();
        await redis.set(String(user._id), JSON.stringify(user));
        if (courseUnlocked) {
          await CourseModel.updateOne(
            { _id: payment.courseId },
            { $inc: { purchased: 1 } }
          );
        }
        NotificationModel.create({
          title: "Payment approved",
          message: courseUnlocked
            ? `Your payment has been approved. You now own every subject of "${course.name}".`
            : `Your payment has been approved. ${boughtSubjects.join(", ")} of "${course.name}" ${boughtSubjects.length === 1 ? "is" : "are"} now available in My Courses.`,
          status: "unread",
          userId: String(user._id),
        }).catch(() => undefined);
      } else if (user && course) {
        // new access, or renewal of an expired/time-limited batch
        const newlyGranted = grantCourseToUser(user, course);
        await user.save();
        await redis.set(String(user._id), JSON.stringify(user));
        if (newlyGranted) {
          // atomic increment — avoids full-document validation on older docs
          await CourseModel.updateOne(
            { _id: payment.courseId },
            { $inc: { purchased: 1 } }
          );
        }

        NotificationModel.create({
          title: "Payment approved",
          message: `Your payment has been approved. "${course.name}" is now available in My Courses.`,
          status: "unread",
          userId: String(user._id),
        }).catch(() => undefined);
      }

      res
        .status(200)
        .json({ success: true, message: "Payment approved successfully" });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

export const rejectPayment = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { reason } = req.body as { reason?: string };
      if (!reason?.trim()) {
        return next(new ErrorHandler("A rejection reason is required", 400));
      }

      const payment = await PaymentModel.findById(req.params.id);
      if (!payment) {
        return next(new ErrorHandler("Payment not found", 404));
      }
      if (payment.status !== "PENDING") {
        return next(
          new ErrorHandler(`Payment is already ${payment.status}`, 400)
        );
      }

      payment.status = "REJECTED";
      payment.rejectionReason = reason.trim();
      payment.verifiedBy = String(req.user?._id);
      payment.verifiedAt = new Date();
      await payment.save();

      NotificationModel.create({
        title: "Payment rejected",
        message: `Your payment was rejected. Reason: ${reason.trim()}`,
        status: "unread",
        userId: payment.userId,
      }).catch(() => undefined);

      res
        .status(200)
        .json({ success: true, message: "Payment rejected successfully" });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// delete a payment record (admin). Removes the record and its proof image.
// It does NOT remove access a payment already granted — remove the course
// from the user for that.
export const deletePayment = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!mongoose.isValidObjectId(req.params.id)) {
        return next(new ErrorHandler("Payment not found", 404));
      }
      const payment = await PaymentModel.findById(req.params.id);
      if (!payment) {
        return next(new ErrorHandler("Payment not found", 404));
      }
      if (payment.proof?.public_id) {
        await deleteMedia(payment.proof.public_id).catch(() => undefined);
      }
      await payment.deleteOne();
      res.status(200).json({ success: true, message: "Payment deleted" });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
