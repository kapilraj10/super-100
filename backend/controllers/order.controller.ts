import { NextFunction, Request, Response } from "express";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import { IOrder } from "../models/order.Model";
import userModel from "../models/user.model";
import CourseModel, { ICourse } from "../models/course.model";
import path from "path";
import ejs from "ejs";
import sendMail from "../utils/sendMail";
import NotificationModel from "../models/notification.Model";
import { getAllOrdersService, newOrder } from "../services/order.service";
import { redis } from "../utils/redis";
import {
  grantSubjectToUser,
  grantCourseToUser,
  activeCourseEntry,
  ownedSubjectNames,
  payableCoursePrice,
} from "../services/course.service";

// amount due for the whole course (minus subjects already bought) or one subject
const orderAmount = (course: any, user: any, subject?: string): number | null => {
  if (!subject) return payableCoursePrice(user, course);
  const entry = (course.subjectPrices ?? []).find((p: any) => p.subject === subject);
  return entry ? Number(entry.price) || 0 : null;
};
import {
  initiateKhaltiPayment as initiateKhalti,
  lookupKhaltiPayment,
} from "../services/payment.service";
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
        return next(
          new ErrorHandler(
            subject
              ? "You have already purchased this subject"
              : "You have already purchased this course",
            400
          )
        );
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
      const khaltiPaymentInfo = payment_info as
        | {
            provider?: string;
            pidx?: string;
            transaction_id?: string;
          }
        | undefined;

      if (amountDue > 0) {
        if (!khaltiPaymentInfo?.provider) {
          return next(new ErrorHandler("Payment information is required", 400));
        }

        if (
          khaltiPaymentInfo.provider !== "khalti" ||
          !khaltiPaymentInfo.pidx ||
          typeof khaltiPaymentInfo.pidx !== "string"
        ) {
          return next(new ErrorHandler("Invalid Khalti payment data", 400));
        }

        const khaltiPayment = await lookupKhaltiPayment(khaltiPaymentInfo.pidx);

        if (khaltiPayment?.status !== "Completed") {
          return next(new ErrorHandler("Payment not completed", 400));
        }

        const expectedAmount = Math.round(amountDue * 100);
        const paidAmount = Number(khaltiPayment?.total_amount || khaltiPayment?.amount || 0);

        if (paidAmount !== expectedAmount) {
          return next(new ErrorHandler("Payment amount mismatch", 400));
        }

        verifiedPaymentInfo = {
          provider: "khalti",
          pidx: khaltiPaymentInfo.pidx,
          transaction_id: khaltiPaymentInfo.transaction_id,
          status: khaltiPayment?.status,
          verification: khaltiPayment,
        } as any;
      }

      const data: any = {
        courseId: course._id,
        ...(subject ? { subject } : {}),
        userId: user._id,
        payment_info: verifiedPaymentInfo,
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
        return next(new ErrorHandler(error.message, 500));
      }

      // user.courses entries are { courseId: string } per the user schema
      let courseUnlocked = true;
      if (subject) {
        courseUnlocked = grantSubjectToUser(user, course, subject).courseUnlocked;
      } else {
        courseUnlocked = grantCourseToUser(user, course);
      }

      await redis.set(req.user?._id, JSON.stringify(user));

    await user.save();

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

      const purchaseOrderId = `${course._id}-${user._id}-${Date.now()}`;

      const response = await initiateKhalti({
        amount,
        purchaseOrderId,
        purchaseOrderName: subject ? `${course.name} — ${subject}` : course.name,
        customerInfo: {
          name: user.name,
          email: user.email,
        },
        merchantExtra: {
          userId: user._id,
          courseId: course._id,
          ...(subject ? { subject } : {}),
        },
      });

      res.status(201).json({
        success: true,
        ...response.data,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
