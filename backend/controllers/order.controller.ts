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
import axios from "axios";
require("dotenv").config();

const khaltiBaseUrl = process.env.KHALTI_BASE_URL || "https://dev.khalti.com/api/v2";

const getKhaltiAuthHeaders = () => ({
  Authorization: `Key ${process.env.KHALTI_SECRET_KEY}`,
  "Content-Type": "application/json",
});

const lookupKhaltiPayment = async (pidx: string) => {
  const response = await axios.post(
    `${khaltiBaseUrl}/epayment/lookup/`,
    { pidx },
    {
      headers: getKhaltiAuthHeaders(),
    }
  );

  return response.data;
};

// create order
export const createOrder = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { courseId, payment_info } = req.body as IOrder;

      const user = await userModel.findById(req.user?._id);

      if (!user) {
        return next(new ErrorHandler("User not found", 404));
      }

      const courseExistInUser = user?.courses.some(
        (course: any) => course._id.toString() === courseId
      );

      if (courseExistInUser) {
        return next(
          new ErrorHandler("You have already purchased this course", 400)
        );
      }

      const course: ICourse | null = await CourseModel.findById(courseId);

      if (!course) {
        return next(new ErrorHandler("Course not found", 404));
      }

      let verifiedPaymentInfo = payment_info;
      const khaltiPaymentInfo = payment_info as
        | {
            provider?: string;
            pidx?: string;
            transaction_id?: string;
          }
        | undefined;

      if (Number(course.price) > 0) {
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

        const expectedAmount = Math.round(Number(course.price) * 100);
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
        userId: user._id,
        payment_info: verifiedPaymentInfo,
      };

      const mailData = {
        order: {
          _id: course._id.toString().slice(0, 6),
          name: course.name,
          price: course.price,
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

    user.courses.push(course._id);

      await redis.set(req.user?._id, JSON.stringify(user));

    await user.save();

      await NotificationModel.create({
        user: user?._id,
        title: "New Order",
        message: `You have a new order from ${course?.name}`,
      });

      course.purchased = course.purchased + 1;

      await course.save();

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
      const { courseId } = req.body as { courseId: string };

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

      const amount = Math.round(Number(course.price) * 100);

      if (amount <= 0) {
        return next(new ErrorHandler("This course does not require payment", 400));
      }

      const purchaseOrderId = `${course._id}-${user._id}-${Date.now()}`;

      const response = await axios.post(
        `${khaltiBaseUrl}/epayment/initiate/`,
        {
          return_url:
            process.env.KHALTI_RETURN_URL ||
            `${process.env.ORIGIN || "http://localhost:3000"}/payment/khalti`,
          website_url:
            process.env.KHALTI_WEBSITE_URL ||
            process.env.ORIGIN ||
            "http://localhost:3000",
          amount,
          purchase_order_id: purchaseOrderId,
          purchase_order_name: course.name,
          customer_info: {
            name: user.name,
            email: user.email,
            phone: "9800000001",
          },
          merchant_name: "LMS",
          merchant_extra: JSON.stringify({
            userId: user._id,
            courseId: course._id,
          }),
        },
        {
          headers: getKhaltiAuthHeaders(),
        }
      );

      res.status(201).json({
        success: true,
        ...response.data,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
