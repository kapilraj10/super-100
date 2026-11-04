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

// purchase state for a whole course, or for one subject of it when `subject`
// is given. A pending full-course payment also blocks buying its subjects.
async function courseAccessState(
  userId: string,
  courseId: string,
  subject?: string
) {
  const [course, user] = await Promise.all([
    CourseModel.findById(courseId),
    userModel.findById(userId).select("courses subjects role"),
  ]);
  const pendingFilter: Record<string, unknown> = {
    userId,
    courseId,
    status: "PENDING",
  };
  pendingFilter.subject = subject
    ? { $in: [subject, null, ""] }
    : { $in: [null, ""] };
  const pendingPayment = await PaymentModel.findOne(pendingFilter);

  const ownsCourse =
    !!user &&
    user.courses.some((c: any) => String(c.courseId) === String(courseId));
  const owned =
    ownsCourse ||
    (!!subject && !!user && ownedSubjectNames(user, courseId).has(subject));
  return { course, user, owned, pendingPayment };
}

// price + display name of a course (or one of its subjects) for this user
function resolveCoursePurchase(course: any, user: any, subject?: string) {
  if (subject) {
    const entry = (course.subjectPrices ?? []).find(
      (p: any) => p.subject === subject
    );
    if (!entry) return null;
    return {
      price: Number(entry.price) || 0,
      itemName: `${course.name} — ${subject}`,
    };
  }
  return { price: payableCoursePrice(user, course), itemName: course.name };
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
        planId,
        methodId,
        amount,
        transactionCode,
        proof,
      } = req.body as {
        type?: "COURSE" | "PLAN";
        courseId?: string;
        subject?: string;
        planId?: string;
        methodId?: string;
        amount?: number;
        transactionCode?: string;
        proof?: string;
      };
      const subject =
        type !== "PLAN" && typeof rawSubject === "string" && rawSubject.trim()
          ? rawSubject.trim()
          : undefined;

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
        const state = await courseAccessState(userId, courseId as string, subject);
        if (!state.course) {
          return next(new ErrorHandler("Course not found", 404));
        }
        const purchase = resolveCoursePurchase(state.course, state.user, subject);
        if (!purchase) {
          return next(
            new ErrorHandler("This subject is not sold separately", 400)
          );
        }
        if (purchase.price <= 0) {
          return next(
            new ErrorHandler(
              subject ? "This subject is free" : "Nothing left to pay for this course",
              400
            )
          );
        }
        price = purchase.price;
        itemName = purchase.itemName;
        alreadyActive = state.owned;
        pendingPayment = state.pendingPayment;
      }

      if (alreadyActive) {
        return next(
          new ErrorHandler(
            type === "PLAN"
              ? "You already have an active subscription for this plan"
              : subject
                ? "You already own this subject"
                : "You already own this course",
            400
          )
        );
      }
      if (pendingPayment) {
        return next(
          new ErrorHandler(
            `A payment for this ${type === "PLAN" ? "plan" : subject ? "subject (or its course)" : "course"} is already pending verification`,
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
            `Paid amount must be at least the ${type === "PLAN" ? "plan" : subject ? "subject" : "course"} price (Rs. ${price})`,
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
        ...(type === "PLAN" ? { planId } : { courseId, ...(subject ? { subject } : {}) }),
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
            ? `${courseMap.get(p.courseId)?.name}${p.subject ? ` — ${p.subject}` : ""}`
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
      const subject =
        typeof req.query.subject === "string" && req.query.subject.trim()
          ? req.query.subject.trim()
          : undefined;
      const userId = String(req.user?._id);

      const { course, user, owned, pendingPayment } = await courseAccessState(
        userId,
        courseId,
        subject
      );
      if (!course) {
        return next(new ErrorHandler("Course not found", 404));
      }

      let latestRejected: IPayment | null = null;
      if (!owned && !pendingPayment) {
        latestRejected = await PaymentModel.findOne({
          userId,
          courseId,
          status: "REJECTED",
          subject: subject ? subject : { $in: [null, ""] },
        }).sort({ updatedAt: -1 });
      }

      let status: "OWNED" | "PENDING" | "REJECTED" | "AVAILABLE";
      if (owned) status = "OWNED";
      else if (pendingPayment) status = "PENDING";
      else if (latestRejected) status = "REJECTED";
      else status = "AVAILABLE";

      // per-subject breakdown
      const access = getCourseAccess(user, course);
      const unlocked = new Set(access.subjects);
      const pendingSubjects = await PaymentModel.find({
        userId,
        courseId,
        status: "PENDING",
      }).select("subject");
      const pendingSet = new Set(
        pendingSubjects.map((p) => p.subject).filter(Boolean) as string[]
      );
      const fullPending = pendingSubjects.some((p) => !p.subject);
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

      const purchase = resolveCoursePurchase(course, user, subject);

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

      const payments = await PaymentModel.find(filter)
        .sort({ createdAt: -1 })
        .limit(200)
        .lean();

      const courseIds = [...new Set(payments.map((p) => p.courseId).filter(Boolean))];
      const planIds = [...new Set(payments.map((p) => p.planId).filter(Boolean))];
      const methodIds = [...new Set(payments.map((p) => p.methodId))];
      const userIds = [...new Set(payments.map((p) => p.userId))];
      const [courses, plans, methods, users] = await Promise.all([
        CourseModel.find({ _id: { $in: courseIds } }).select("name"),
        PlanModel.find({ _id: { $in: planIds } }).select("name"),
        PaymentMethodModel.find({ _id: { $in: methodIds } }).select("name"),
        userModel.find({ _id: { $in: userIds } }).select("name email"),
      ]);
      const courseMap = new Map(courses.map((c: any) => [String(c._id), c.name]));
      const planMap = new Map(plans.map((p: any) => [String(p._id), p.name]));
      const methodMap = new Map(methods.map((m: any) => [String(m._id), m.name]));
      const userMap = new Map(
        users.map((u: any) => [String(u._id), { name: u.name, email: u.email }])
      );

      const enriched = payments.map((p) => ({
        ...p,
        courseName:
          (p.courseId && courseMap.get(p.courseId)
            ? `${courseMap.get(p.courseId)}${p.subject ? ` — ${p.subject}` : ""}`
            : undefined) ??
          (p.planId ? planMap.get(p.planId) : undefined) ??
          "Item removed",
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

      if (user && course && payment.subject) {
        // single subject → unlock it; owning every subject unlocks the course
        const { courseUnlocked } = grantSubjectToUser(
          user,
          course,
          payment.subject
        );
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
            : `Your payment has been approved. "${payment.subject}" of "${course.name}" is now available in My Courses.`,
          status: "unread",
          userId: String(user._id),
        }).catch(() => undefined);
      } else if (user && course) {
        const alreadyOwned = user.courses.some(
          (c: any) => String(c.courseId) === payment.courseId
        );
        if (!alreadyOwned) {
          user.courses.push({
            courseId: payment.courseId,
          } as any);
          await redis.set(String(user._id), JSON.stringify(user));
          await user.save();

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
