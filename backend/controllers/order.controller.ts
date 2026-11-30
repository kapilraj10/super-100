import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import { IOrder } from "../models/order.Model";
import OrderModel from "../models/order.Model";
import userModel from "../models/user.model";
import CourseModel, { ICourse } from "../models/course.model";
import path from "path";
import { randomUUID } from "crypto";
import ejs from "ejs";
import sendMail from "../utils/sendMail";
import NotificationModel from "../models/notification.Model";
import { getAllOrdersService, newOrder } from "../services/order.service";
import {
  activeCourseEntry,
  ownedSubjectNames,
  ownsAllSubjects,
  payableCoursePrice,
} from "../services/course.service";
import { setCachedUser } from "../utils/session";

// amount due for the whole course (minus subjects already bought) or one subject
const orderAmount = (course: any, user: any, subject?: string): number | null => {
  if (!subject) return payableCoursePrice(user, course);
  const entry = (course.subjectPrices ?? []).find((p: any) => p.subject === subject);
  return entry ? Number(entry.price) || 0 : null;
};

const grantCourseAccessOnce = async (
  userId: string,
  course: ICourse,
  paymentIntentIds: string[] = [],
  entitlementSource: "payment" | "subject_bundle" | "other" = "other",
  unattributedSource = false
): Promise<boolean> => {
  const courseId = String(course._id);
  const user = await userModel.findById(userId).select("courses");
  if (!user) throw new ErrorHandler("User not found", 404);
  if (activeCourseEntry(user, courseId)) {
    const intentIds = paymentIntentIds.filter(Boolean);
    if (intentIds.length > 0 && entitlementSource === "payment") {
      await userModel.updateOne(
        { _id: userId, "courses.courseId": courseId },
        {
          $addToSet: {
            "courses.$.coursePaymentIntentIds": { $each: intentIds },
          },
        }
      );
    }
    return false;
  }

  const now = new Date();
  const days = Number(course.validityDays) || 0;
  const existing = user.courses.find(
    (entry: any) => String(entry.courseId) === courseId
  );
  const expiresAt = days > 0
    ? new Date(now.getTime() + days * 24 * 60 * 60 * 1000)
    : null;

  if (existing) {
    const filter: Record<string, unknown> = {
      _id: userId,
      "courses.courseId": courseId,
    };
    const result = await userModel.updateOne(filter, {
      $set: {
        "courses.$.grantedAt": now,
        "courses.$.expiresAt": expiresAt,
        "courses.$.entitlementSource": entitlementSource,
        "courses.$.coursePaymentIntentIds": paymentIntentIds,
        "courses.$.unattributedSource": unattributedSource,
      },
    });
    return result.modifiedCount > 0;
  }

  const result = await userModel.updateOne(
    { _id: userId, "courses.courseId": { $ne: courseId } },
    {
      $push: {
        courses: {
          courseId,
          grantedAt: now,
          expiresAt,
          entitlementSource,
          coursePaymentIntentIds: paymentIntentIds,
          unattributedSource,
        },
      },
    }
  );
  return result.modifiedCount > 0;
};

const grantSubjectAccessOnce = async (
  userId: string,
  courseId: string,
  subject: string,
  paymentIntentId?: string
): Promise<void> => {
  const entry = {
    courseId,
    subject,
    ...(paymentIntentId
      ? {
          entitlementSource: "payment" as const,
          paymentIntentIds: [paymentIntentId],
          unattributedSource: false,
        }
      : { entitlementSource: "other" as const, unattributedSource: true }),
  };
  const inserted = await userModel.updateOne(
    {
      _id: userId,
      subjects: { $not: { $elemMatch: { courseId, subject } } },
    },
    { $push: { subjects: entry } }
  );
  if (inserted.modifiedCount > 0 || !paymentIntentId) return;

  await userModel.updateOne(
    {
      _id: userId,
      subjects: { $elemMatch: { courseId, subject } },
    },
    { $addToSet: { "subjects.$.paymentIntentIds": paymentIntentId } }
  );
};
import { initiateKhaltiPayment as initiateKhalti } from "../services/payment.service";
import { verifyAndConsumeKhaltiIntent } from "../services/paymentIntent.service";
import PaymentIntentModel from "../models/paymentIntent.model";
require("dotenv").config();

// create order
export const createOrder = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId, payment_info, subject: rawSubject } = req.body as IOrder & {
        subject?: string;
      };
      const subject =
        typeof rawSubject === "string" && rawSubject.trim() ? rawSubject.trim() : undefined;

      if (subject && process.env.ALLOW_SUBJECT_PURCHASE !== "true") {
        return next(
          new ErrorHandler("Subjects are sold only as part of a batch", 400)
        );
      }

      const user = await userModel.findById(req.user?._id);

      if (!user) {
        return next(new ErrorHandler("User not found", 404));
      }

      const courseExistInUser =
        Boolean(activeCourseEntry(user, courseId)) || (!!subject && ownedSubjectNames(user, courseId).has(subject));

      if (courseExistInUser) {
        const paymentInfo = payment_info as
          | { intentId?: string; provider?: string }
          | undefined;
        const priorOrder = paymentInfo?.intentId
          ? await OrderModel.findOne({
              paymentIntentId: paymentInfo.intentId,
              userId: String(user._id),
              courseId: String(courseId),
              subject: subject || { $in: [null, ""] },
            })
          : null;
        if (priorOrder) {
          return res.status(200).json({ success: true, order: priorOrder });
        }

        const completedIntent =
          paymentInfo?.provider === "khalti" && paymentInfo.intentId
            ? await PaymentIntentModel.findOne({
                intentId: paymentInfo.intentId,
                userId: String(user._id),
                kind: "COURSE",
                courseId: String(courseId),
                subject: subject || "",
                status: "CONSUMED",
              })
            : null;
        if (!completedIntent) {
          return next(
            new ErrorHandler(
              subject
                ? "You have already purchased this subject"
                : "You have already purchased this course",
              400
            )
          );
        }
      }

      const course: ICourse | null = await CourseModel.findById(courseId);

      if (!course) {
        return next(new ErrorHandler("Course not found", 404));
      }

      const amountDue = orderAmount(course, user, subject);
      if (amountDue === null) {
        return next(new ErrorHandler("This subject is not sold separately", 400));
      }

      let verifiedPaymentInfo = payment_info;
      let paymentIntentId: string | undefined;
      const khaltiPaymentInfo = payment_info as
        | {
            provider?: string;
            pidx?: string;
            intentId?: string;
            transaction_id?: string;
          }
        | undefined;

      if (amountDue > 0) {
        if (
          !khaltiPaymentInfo?.provider ||
          khaltiPaymentInfo.provider !== "khalti"
        ) {
          return next(new ErrorHandler("Payment information is required", 400));
        }

        const { intent, payment } = await verifyAndConsumeKhaltiIntent({
          pidx: khaltiPaymentInfo.pidx,
          intentId: khaltiPaymentInfo.intentId,
          userId: String(user._id),
          kind: "COURSE",
          amount: Math.round(amountDue * 100),
          courseId: String(course._id),
          subject,
        });

        verifiedPaymentInfo = {
          provider: "khalti",
          pidx: intent.pidx,
          intentId: intent.intentId,
          transaction_id: payment?.transaction_id,
          status: payment?.status,
          verification: payment,
        } as any;
        paymentIntentId = intent.intentId;
      }

      const data: any = {
        courseId: course._id,
        ...(subject ? { subject } : {}),
        userId: user._id,
        payment_info: verifiedPaymentInfo,
        ...(paymentIntentId ? { paymentIntentId } : {}),
      };

      const mailData = {
        order: {
          _id: course._id.toString().slice(0, 6),
          name: subject ? `${course.name} — ${subject}` : course.name,
          price: amountDue,
          date: new Date().toLocaleDateString("en-US", {
            year: "numeric",
            month: "long",
            day: "numeric",
          }),
        },
      };

      const html = await ejs.renderFile(
        path.join(__dirname, "../mails/order-confirmation.ejs"),
        { order: mailData }
      );

      try {
        if (user) {
          await sendMail({
            email: user.email,
            subject: "Order Confirmation",
            template: "order-confirmation.ejs",
            data: mailData,
          });
        }
      } catch (error: any) {
        if (error instanceof ErrorHandler) return next(error);
        return next(new ErrorHandler(error.message, 500));
      }

      // user.courses entries are { courseId: string } per the user schema
      let courseUnlocked = false;
      if (subject) {
        await grantSubjectAccessOnce(
          String(user._id),
          String(course._id),
          subject,
          paymentIntentId
        );
        const updatedUser = await userModel.findById(user._id);
        if (updatedUser && ownsAllSubjects(updatedUser, course)) {
          courseUnlocked = await grantCourseAccessOnce(
            String(user._id),
            course,
            [],
            "subject_bundle"
          );
        }
      } else {
        courseUnlocked = await grantCourseAccessOnce(
          String(user._id),
          course,
          paymentIntentId ? [paymentIntentId] : [],
          paymentIntentId ? "payment" : "other",
          !paymentIntentId
        );
      }

      const updatedUser = await userModel.findById(user._id);
      if (updatedUser) await setCachedUser(String(user._id), updatedUser);

      await NotificationModel.create({
        user: user?._id,
        title: "New Order",
        message: `You have a new order from ${course?.name}`,
      });

      if (courseUnlocked) {
        await CourseModel.updateOne({ _id: course._id }, { $inc: { purchased: 1 } });
      }

      newOrder(data, res, next);
    } catch (error: any) {
      if (error instanceof ErrorHandler) return next(error);
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// get All orders --- only for admin
export const getAllOrders = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      getAllOrdersService(res);
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// initiate khalti payment
export const initiateKhaltiPayment = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId, subject: rawSubject } = req.body as {
        courseId: string;
        subject?: string;
      };
      const subject =
        typeof rawSubject === "string" && rawSubject.trim() ? rawSubject.trim() : undefined;

      if (subject && process.env.ALLOW_SUBJECT_PURCHASE !== "true") {
        return next(
          new ErrorHandler("Subjects are sold only as part of a batch", 400)
        );
      }

      if (!courseId) {
        return next(new ErrorHandler("courseId is required", 400));
      }

      if (!process.env.KHALTI_SECRET_KEY) {
        return next(new ErrorHandler("Khalti secret key is not configured", 500));
      }

      const course = await CourseModel.findById(courseId);
      const user = await userModel.findById(req.user?._id);

      if (!course) {
        return next(new ErrorHandler("Course not found", 404));
      }

      if (!user) {
        return next(new ErrorHandler("User not found", 404));
      }

      const due = orderAmount(course, user, subject);
      if (due === null) {
        return next(new ErrorHandler("This subject is not sold separately", 400));
      }
      const amount = Math.round(due * 100);

      if (amount <= 0) {
        return next(new ErrorHandler("This course does not require payment", 400));
      }

      const purchaseOrderId = randomUUID();
      const intent = await PaymentIntentModel.create({
        intentId: purchaseOrderId,
        userId: String(user._id),
        kind: "COURSE",
        courseId: String(course._id),
        subject: subject || "",
        amount,
        currency: "NPR",
        status: "PENDING",
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      });

      let response: any;
      try {
        response = await initiateKhalti({
          amount,
          purchaseOrderId,
          purchaseOrderName: subject ? `${course.name} — ${subject}` : course.name,
          customerInfo: {
            name: user.name,
            email: user.email,
          },
          merchantExtra: {
            userId: String(user._id),
            courseId: String(course._id),
            intentId: purchaseOrderId,
            ...(subject ? { subject } : {}),
          },
        });
      } catch (error) {
        await PaymentIntentModel.deleteOne({ _id: intent._id });
        throw error;
      }

      if (response?.pidx) {
        await PaymentIntentModel.updateOne(
          { _id: intent._id },
          { $set: { pidx: String(response.pidx) } }
        );
      }

      res.status(201).json({
        success: true,
        ...response,
        intentId: purchaseOrderId,
      });
    } catch (error: any) {
      if (error instanceof ErrorHandler) return next(error);
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
