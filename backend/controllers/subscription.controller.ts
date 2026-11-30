import { NextFunction, Request, Response } from "express";
import { randomUUID } from "crypto";
import { CatchAsyncError } from "../middleware/catchAsyncErrors";
import ErrorHandler from "../utils/ErrorHandler";
import PlanModel from "../models/plan.model";
import SubscriptionModel from "../models/subscription.model";
import NotificationModel from "../models/notification.Model";
import userModel from "../models/user.model";
import { initiateKhaltiPayment } from "../services/payment.service";
import { verifyAndConsumeKhaltiIntent } from "../services/paymentIntent.service";
import PaymentIntentModel from "../models/paymentIntent.model";
import {
  getActiveSubscription,
  getLatestSubscription,
} from "../services/subscription.service";

// list active plans --- public
export const getPlans = CatchAsyncError(
  async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const plans = await PlanModel.find({ isActive: true }).sort({
        sortOrder: 1,
        price: 1,
      });

      res.status(200).json({
        success: true,
        plans,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// create plan --- admin
export const createPlan = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { name, description, price, durationDays, features, sortOrder } =
        req.body as {
          name?: string;
          description?: string;
          price?: number;
          durationDays?: number;
          features?: string[];
          sortOrder?: number;
        };

      if (!name || price === undefined || !durationDays) {
        return next(
          new ErrorHandler("name, price and durationDays are required", 400)
        );
      }

      if (Number(price) < 0 || Number(durationDays) < 1) {
        return next(new ErrorHandler("Invalid price or duration", 400));
      }

      const plan = await PlanModel.create({
        name,
        description,
        price: Number(price),
        durationDays: Number(durationDays),
        features: Array.isArray(features) ? features : [],
        sortOrder: sortOrder ?? 0,
      });

      res.status(201).json({
        success: true,
        plan,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// edit plan --- admin
export const editPlan = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const plan = await PlanModel.findById(id);

      if (!plan) {
        return next(new ErrorHandler("Plan not found", 404));
      }

      const data = req.body as Record<string, unknown>;
      if (data.name !== undefined) plan.name = data.name as string;
      if (data.description !== undefined) plan.description = data.description as string;
      if (data.price !== undefined) plan.price = Number(data.price);
      if (data.durationDays !== undefined) plan.durationDays = Number(data.durationDays);
      if (Array.isArray(data.features)) plan.features = data.features as string[];
      if (data.isActive !== undefined) plan.isActive = Boolean(data.isActive);
      if (data.sortOrder !== undefined) plan.sortOrder = Number(data.sortOrder);

      await plan.save();

      res.status(200).json({
        success: true,
        plan,
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 400));
    }
  }
);

// delete plan --- admin
export const deletePlan = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { id } = req.params;
      const plan = await PlanModel.findById(id);

      if (!plan) {
        return next(new ErrorHandler("Plan not found", 404));
      }

      await plan.deleteOne({ _id: id });

      res.status(200).json({
        success: true,
        message: "Plan deleted successfully",
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// current user's subscription status
export const getCurrentSubscription = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = String(req.user?._id);

      const [active, latest] = await Promise.all([
        getActiveSubscription(userId),
        getLatestSubscription(userId),
      ]);

      res.status(200).json({
        success: true,
        subscription: {
          hasActive: Boolean(active),
          planName: active?.planName ?? latest?.planName ?? null,
          planId: active?.planId ?? latest?.planId ?? null,
          status: active ? "active" : latest?.status ?? null,
          startDate: active?.startDate ?? latest?.startDate ?? null,
          endDate: active?.endDate ?? latest?.endDate ?? null,
        },
      });
    } catch (error: any) {
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

// initiate khalti payment for a plan
export const initiateSubscriptionPayment = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { planId } = req.body as { planId?: string };

      if (!planId) {
        return next(new ErrorHandler("planId is required", 400));
      }

      if (!process.env.KHALTI_SECRET_KEY) {
        return next(new ErrorHandler("Khalti secret key is not configured", 500));
      }

      const [plan, user] = await Promise.all([
        PlanModel.findById(planId),
        userModel.findById(req.user?._id),
      ]);

      if (!plan || !plan.isActive) {
        return next(new ErrorHandler("Plan not found", 404));
      }

      const amount = Math.round(Number(plan.price) * 100);

      if (amount <= 0) {
        return next(
          new ErrorHandler("This plan is free and does not require payment", 400)
        );
      }

      const alreadyActive = await getActiveSubscription(String(req.user?._id));

      if (
        alreadyActive &&
        String(alreadyActive.planId) === String(planId)
      ) {
        return next(
          new ErrorHandler("You already have an active subscription for this plan", 400)
        );
      }

      const purchaseOrderId = randomUUID();
      const intent = await PaymentIntentModel.create({
        intentId: purchaseOrderId,
        userId: String(req.user?._id),
        kind: "SUBSCRIPTION",
        planId: String(plan._id),
        amount,
        currency: "NPR",
        status: "PENDING",
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      });

      let response: any;
      try {
        response = await initiateKhaltiPayment({
          amount,
          purchaseOrderId,
          purchaseOrderName: `Super100 ${plan.name} Subscription`,
          customerInfo: {
            name: user?.name ?? "Super100 User",
            email: user?.email ?? "",
          },
          merchantExtra: {
            type: "subscription",
            userId: String(req.user?._id),
            planId: String(plan._id),
            intentId: purchaseOrderId,
          },
          returnUrl:
            process.env.KHALTI_SUBSCRIPTION_RETURN_URL ||
            `${process.env.KHALTI_RETURN_URL || process.env.ORIGIN || "http://localhost:3000"}/payment/khalti?type=subscription`,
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
      return next(new ErrorHandler(error.message, 500));
    }
  }
);

interface ICreateSubscriptionBody {
  planId?: string;
  payment_info?: {
    provider?: string;
    pidx?: string;
    intentId?: string;
    transaction_id?: string;
  };
}

// verify payment + activate subscription
export const createSubscription = CatchAsyncError(
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { planId, payment_info } = req.body as ICreateSubscriptionBody;

      if (!planId) {
        return next(new ErrorHandler("planId is required", 400));
      }

      const plan = await PlanModel.findById(planId);

      if (!plan || !plan.isActive) {
        return next(new ErrorHandler("Plan not found", 404));
      }

      const userId = String(req.user?._id);

      const amount = Math.round(Number(plan.price) * 100);

      let verifiedPaymentInfo: object | undefined;
      let paymentIntentId: string | undefined;

      if (amount > 0) {
        if (!payment_info?.provider || payment_info.provider !== "khalti") {
          return next(new ErrorHandler("Payment information is required", 400));
        }

        const { intent, payment } = await verifyAndConsumeKhaltiIntent({
          pidx: payment_info.pidx,
          intentId: payment_info.intentId,
          userId,
          kind: "SUBSCRIPTION",
          amount,
          planId: String(plan._id),
        });

        verifiedPaymentInfo = {
          provider: "khalti",
          pidx: intent.pidx,
          intentId: intent.intentId,
          transaction_id: payment?.transaction_id,
          status: payment?.status,
          verification: payment,
        };
        paymentIntentId = intent.intentId;
      }

      const existing = await getActiveSubscription(userId);

      if (existing && String(existing.planId) === String(planId)) {
        const samePurchase = paymentIntentId
          ? await SubscriptionModel.findOne({ paymentIntentId })
          : null;
        if (samePurchase) {
          return res.status(200).json({
            success: true,
            message: "Subscription activated successfully",
            subscription: samePurchase,
          });
        }
        return next(
          new ErrorHandler("You already have an active subscription for this plan", 400)
        );
      }

      // extend from the current expiry when renewing early
      const now = new Date();
      const base =
        existing && existing.endDate > now ? new Date(existing.endDate) : now;
      const endDate = new Date(base.getTime() + plan.durationDays * 24 * 60 * 60 * 1000);

      const subscriptionData = {
        userId,
        planId,
        planName: plan.name,
        price: Number(plan.price),
        status: "active",
        startDate: now,
        endDate,
        payment_info: verifiedPaymentInfo,
        ...(paymentIntentId ? { paymentIntentId } : {}),
      };
      let subscription;
      if (paymentIntentId) {
        try {
          subscription = await SubscriptionModel.findOneAndUpdate(
            { paymentIntentId },
            { $setOnInsert: subscriptionData },
            { new: true, upsert: true }
          );
        } catch (error: any) {
          if (error?.code !== 11000) throw error;
          subscription = await SubscriptionModel.findOne({ paymentIntentId });
          if (!subscription) throw error;
        }
      } else {
        subscription = await SubscriptionModel.create(subscriptionData);
      }

      await NotificationModel.create({
        userId,
        title: "Subscription Activated",
        message: `Your ${plan.name} subscription is active until ${endDate.toDateString()}.`,
      });

      res.status(201).json({
        success: true,
        message: "Subscription activated successfully",
        subscription,
      });
    } catch (error: any) {
      if (error instanceof ErrorHandler) return next(error);
      return next(new ErrorHandler(error.message, 500));
    }
  }
);
