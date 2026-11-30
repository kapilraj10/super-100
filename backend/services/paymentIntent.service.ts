import ErrorHandler from "../utils/ErrorHandler";
import PaymentIntentModel, { IPaymentIntent } from "../models/paymentIntent.model";
import { lookupKhaltiPayment } from "./payment.service";
import {
  assertKhaltiRefundLookupBinding,
  isKhaltiRefunded,
  revokeKhaltiEntitlement,
} from "./khaltiRefund.service";

const RECONCILIATION_INTERVAL_MS = 24 * 60 * 60 * 1000;

interface VerifyIntentInput {
  pidx?: string;
  intentId?: string;
  userId: string;
  kind: "COURSE" | "SUBSCRIPTION";
  amount: number;
  courseId?: string;
  subject?: string;
  planId?: string;
}

export const verifyAndConsumeKhaltiIntent = async (
  input: VerifyIntentInput
): Promise<{ intent: IPaymentIntent; payment: any }> => {
  const selectors: any[] = [];
  if (input.pidx) selectors.push({ pidx: input.pidx });
  if (input.intentId) selectors.push({ intentId: input.intentId });
  if (!selectors.length) {
    throw new ErrorHandler("Payment intent reference is required", 400);
  }

  const query: any = {
    userId: String(input.userId),
    kind: input.kind,
    amount: Number(input.amount),
    $or: selectors,
  };
  if (input.kind === "COURSE") {
    query.courseId = String(input.courseId);
    query.subject = input.subject || "";
  } else {
    query.planId = String(input.planId);
  }

  const intent = await PaymentIntentModel.findOne({
    ...query,
    status: { $in: ["PENDING", "CONSUMED"] },
  });
  if (!intent) {
    throw new ErrorHandler("Payment intent not found for this purchase", 400);
  }

  const pidx = input.pidx || intent.pidx;
  if (!pidx || (intent.pidx && intent.pidx !== pidx)) {
    throw new ErrorHandler("Payment reference mismatch", 400);
  }

  if (
    intent.status === "PENDING" &&
    intent.expiresAt.getTime() <= Date.now()
  ) {
    await PaymentIntentModel.updateOne(
      { _id: intent._id, status: "PENDING" },
      { $set: { status: "FAILED" } }
    );
    throw new ErrorHandler("Payment intent expired", 400);
  }
  if (intent.currency !== "NPR") {
    throw new ErrorHandler("Unsupported payment currency", 400);
  }

  const payment = await lookupKhaltiPayment(pidx);
  const paymentStatus = String(payment?.status ?? "").toLowerCase();
  const refunded = isKhaltiRefunded(payment);
  if (refunded) {
    assertKhaltiRefundLookupBinding(intent, payment);
  }
  if (paymentStatus !== "completed" || refunded) {
    const status =
      refunded
        ? "REFUNDED"
        : intent.status === "PENDING" &&
            ["pending", "initiated"].includes(paymentStatus)
          ? "PENDING"
          : "FAILED";
    if (status === "REFUNDED" && intent.status === "CONSUMED") {
      await revokeKhaltiEntitlement(intent, payment);
    }
    await PaymentIntentModel.updateOne(
      { _id: intent._id, status: intent.status },
      {
        $set: {
          status,
          ...(status === "REFUNDED"
            ? {
                paymentInfo: payment,
                refundedAt: new Date(),
                lastReconciledAt: new Date(),
              }
            : {}),
        },
        ...(status === "REFUNDED" ? { $unset: { nextReconciliationAt: 1 } } : {}),
      }
    );
    throw new ErrorHandler(
      status === "PENDING"
        ? "Payment is still pending"
        : status === "REFUNDED"
          ? "Payment was refunded"
          : "Payment was not completed",
      status === "PENDING" ? 409 : 400
    );
  }

  const paidAmount = Number(payment?.total_amount ?? payment?.amount);
  if (paidAmount !== Number(intent.amount)) {
    await PaymentIntentModel.updateOne(
      { _id: intent._id, status: intent.status },
      { $set: { status: "FAILED" } }
    );
    throw new ErrorHandler("Payment amount mismatch", 400);
  }
  if (String(payment?.purchase_order_id ?? "") !== String(intent.intentId)) {
    await PaymentIntentModel.updateOne(
      { _id: intent._id, status: intent.status },
      { $set: { status: "FAILED" } }
    );
    throw new ErrorHandler("Payment order mismatch", 400);
  }
  const paidCurrency = payment?.currency ?? payment?.currency_code;
  if (paidCurrency && String(paidCurrency).toUpperCase() !== intent.currency) {
    await PaymentIntentModel.updateOne(
      { _id: intent._id, status: intent.status },
      { $set: { status: "FAILED" } }
    );
    throw new ErrorHandler("Payment currency mismatch", 400);
  }
  const transactionId = payment?.transaction_id
    ? String(payment.transaction_id)
    : undefined;

  if (intent.status === "CONSUMED") {
    if (!intent.paymentInfo) {
      throw new ErrorHandler("Consumed payment is missing verification data", 409);
    }
    await PaymentIntentModel.updateOne(
      { _id: intent._id, status: "CONSUMED" },
      {
        $set: {
          lastReconciledAt: new Date(),
          nextReconciliationAt: new Date(Date.now() + RECONCILIATION_INTERVAL_MS),
          paymentInfo: payment,
        },
      }
    );
    return { intent, payment };
  }

  let consumed: IPaymentIntent | null;
  try {
    consumed = await PaymentIntentModel.findOneAndUpdate(
      {
        _id: intent._id,
        status: "PENDING",
        expiresAt: { $gt: new Date() },
      },
      {
        $set: {
          status: "CONSUMED",
          pidx,
          transactionId,
          paymentInfo: payment,
          lastReconciledAt: new Date(),
          nextReconciliationAt: new Date(
            Date.now() + RECONCILIATION_INTERVAL_MS
          ),
        },
      },
      { new: true, runValidators: true }
    );
  } catch (error: any) {
    if (error?.code === 11000) {
      await PaymentIntentModel.updateOne(
        { _id: intent._id, status: "PENDING" },
        { $set: { status: "FAILED" } }
      );
      throw new ErrorHandler("This Khalti transaction has already been used", 409);
    }
    throw error;
  }
  if (!consumed) {
    const alreadyConsumed = await PaymentIntentModel.findOne({
      _id: intent._id,
      status: "CONSUMED",
      pidx,
    });
    if (alreadyConsumed?.paymentInfo) {
      return { intent: alreadyConsumed, payment: alreadyConsumed.paymentInfo };
    }
    throw new ErrorHandler("This payment has already been used or expired", 409);
  }

  return { intent: consumed, payment };
};
