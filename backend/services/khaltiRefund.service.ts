import OrderModel from "../models/order.Model";
import PaymentIntentModel, { IPaymentIntent } from "../models/paymentIntent.model";
import SubscriptionModel from "../models/subscription.model";
import CourseModel from "../models/course.model";
import userModel from "../models/user.model";
import { lookupKhaltiPayment } from "./payment.service";
import { ownsAllSubjects } from "./course.service";
import { setCachedUser } from "../utils/session";
import { scheduleJob } from "../utils/cron";

const RECONCILIATION_INTERVAL_MS = 24 * 60 * 60 * 1000;
const RETRY_INTERVAL_MS = 60 * 60 * 1000;
const RECONCILIATION_BATCH_SIZE = 25;
const RECONCILABLE_PAYMENT_STATUSES = ["CONSUMED", "COMPLETED"];

export const isKhaltiRefunded = (payment: any): boolean => {
  const status = String(payment?.status ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, " ");
  return (
    payment?.refunded === true ||
    status === "refunded" ||
    status === "partially refunded"
  );
};

const removeCoursePaymentReference = async (
  userId: string,
  courseId: string,
  intentId: string
): Promise<void> => {
  await userModel.updateOne(
    { _id: userId, "courses.courseId": courseId },
    { $pull: { "courses.$.coursePaymentIntentIds": intentId } }
  );
};

const removeSubjectPaymentReference = async (
  userId: string,
  courseId: string,
  subject: string,
  intentId: string
): Promise<void> => {
  await userModel.updateOne(
    {
      _id: userId,
      subjects: { $elemMatch: { courseId, subject } },
    },
    {
      $pull: {
        "subjects.$.paymentIntentIds": intentId,
      },
    }
  );
  await userModel.updateOne(
    {
      _id: userId,
      subjects: {
        $elemMatch: {
          courseId,
          subject,
          entitlementSource: "payment",
          paymentIntentIds: { $size: 0 },
        },
      },
    },
    {
      $pull: {
        subjects: {
          courseId,
          subject,
          entitlementSource: "payment",
          paymentIntentIds: { $size: 0 },
        },
      },
    }
  );
};

export const revokeKhaltiEntitlement = async (
  intent: IPaymentIntent,
  payment: any
): Promise<void> => {
  if (intent.kind === "SUBSCRIPTION") {
    await SubscriptionModel.updateOne(
      { paymentIntentId: intent.intentId, status: { $ne: "cancelled" } },
      {
        $set: {
          status: "cancelled",
          "payment_info.status": payment?.status ?? "Refunded",
          "payment_info.refunded": true,
        },
      }
    );
    return;
  }

  if (!intent.courseId) return;
  const userId = String(intent.userId);
  const courseId = String(intent.courseId);
  let courseAccessRemoved = false;

  if (intent.subject) {
    await removeSubjectPaymentReference(
      userId,
      courseId,
      intent.subject,
      intent.intentId
    );
    await userModel.updateOne(
      { _id: userId, "courses.courseId": courseId },
      {
        $pull: {
          "courses.$.coursePaymentIntentIds": intent.intentId,
        },
      }
    );

    const user = await userModel.findById(userId);
    const course = await CourseModel.findById(courseId);
    if (
      user &&
      course &&
      !ownsAllSubjects(user, course)
    ) {
      const result = await userModel.updateOne(
        {
          _id: userId,
          courses: {
            $elemMatch: {
              courseId,
              entitlementSource: "subject_bundle",
              coursePaymentIntentIds: { $size: 0 },
              unattributedSource: { $ne: true },
            },
          },
        },
        {
          $pull: {
            courses: {
              courseId,
              entitlementSource: "subject_bundle",
              coursePaymentIntentIds: { $size: 0 },
              unattributedSource: { $ne: true },
            },
          },
        }
      );
      courseAccessRemoved = result.modifiedCount > 0;
    }
  } else {
    await removeCoursePaymentReference(
      userId,
      courseId,
      intent.intentId
    );
    const user = await userModel.findById(userId);
    const course = await CourseModel.findById(courseId);
    const entry = user?.courses.find(
      (item: any) => String(item.courseId) === courseId
    ) as any;
    const paymentSourcesRemain =
      (entry?.coursePaymentIntentIds?.length ?? 0) > 0;
    const completeSubjectBundle =
      Boolean(user && course && ownsAllSubjects(user, course));
    if (
      entry?.entitlementSource === "payment" &&
      !paymentSourcesRemain &&
      completeSubjectBundle
    ) {
      await userModel.updateOne(
        { _id: userId, "courses.courseId": courseId },
        { $set: { "courses.$.entitlementSource": "subject_bundle" } }
      );
    } else if (
      entry?.entitlementSource === "payment" &&
      !paymentSourcesRemain &&
      entry.unattributedSource !== true
    ) {
      const result = await userModel.updateOne(
        {
          _id: userId,
          courses: {
            $elemMatch: {
              courseId,
              entitlementSource: "payment",
              coursePaymentIntentIds: { $size: 0 },
              unattributedSource: { $ne: true },
            },
          },
        },
        {
          $pull: {
            courses: {
              courseId,
              entitlementSource: "payment",
              coursePaymentIntentIds: { $size: 0 },
              unattributedSource: { $ne: true },
            },
          },
        }
      );
      courseAccessRemoved = result.modifiedCount > 0;
    } else if (
      entry?.entitlementSource === "subject_bundle" &&
      !paymentSourcesRemain &&
      !completeSubjectBundle &&
      entry.unattributedSource !== true
    ) {
      const result = await userModel.updateOne(
        {
          _id: userId,
          courses: {
            $elemMatch: {
              courseId,
              entitlementSource: "subject_bundle",
              coursePaymentIntentIds: { $size: 0 },
              unattributedSource: { $ne: true },
            },
          },
        },
        {
          $pull: {
            courses: {
              courseId,
              entitlementSource: "subject_bundle",
              coursePaymentIntentIds: { $size: 0 },
              unattributedSource: { $ne: true },
            },
          },
        }
      );
      courseAccessRemoved = result.modifiedCount > 0;
    }
  }

  await OrderModel.updateOne(
    { paymentIntentId: intent.intentId },
    {
      $set: {
        "payment_info.status": payment?.status ?? "Refunded",
        "payment_info.refunded": true,
      },
    }
  );

  if (courseAccessRemoved) {
    await CourseModel.updateOne(
      { _id: courseId, purchased: { $gt: 0 } },
      { $inc: { purchased: -1 } }
    );
  }
  const updatedUser = await userModel.findById(userId);
  if (updatedUser) await setCachedUser(userId, updatedUser);
};

export const assertKhaltiRefundLookupBinding = (
  intent: IPaymentIntent,
  payment: any
): void => {
  if (String(payment?.pidx ?? "") !== String(intent.pidx ?? "")) {
    throw new Error("Khalti lookup pidx does not match the stored payment intent");
  }
  if (String(payment?.purchase_order_id ?? "") !== intent.intentId) {
    throw new Error("Khalti lookup order does not match the stored payment intent");
  }
  const amount = Number(payment?.total_amount ?? payment?.amount);
  if (!Number.isFinite(amount) || amount !== Number(intent.amount)) {
    throw new Error("Khalti lookup amount does not match the stored payment intent");
  }
  const transactionId = payment?.transaction_id
    ? String(payment.transaction_id)
    : undefined;
  if (
    intent.transactionId &&
    transactionId !== intent.transactionId
  ) {
    throw new Error("Khalti lookup transaction does not match the stored payment intent");
  }
  const currency = payment?.currency ?? payment?.currency_code;
  if (currency && String(currency).toUpperCase() !== intent.currency) {
    throw new Error("Khalti lookup currency does not match the stored payment intent");
  }
};

export const reconcileKhaltiRefunds = async (): Promise<void> => {
  const now = new Date();
  const intents = await PaymentIntentModel.find({
    status: { $in: RECONCILABLE_PAYMENT_STATUSES },
    $or: [
      { nextReconciliationAt: { $lte: now } },
      { nextReconciliationAt: { $exists: false } },
    ],
  })
    .sort({ nextReconciliationAt: 1, _id: 1 })
    .limit(RECONCILIATION_BATCH_SIZE);

  for (const intent of intents) {
    try {
      if (!intent.pidx) {
        throw new Error(`Consumed Khalti intent ${intent.intentId} has no pidx`);
      }
      const payment = await lookupKhaltiPayment(intent.pidx);
      assertKhaltiRefundLookupBinding(intent, payment);
      const status = String(payment?.status ?? "").trim().toLowerCase();
      if (isKhaltiRefunded(payment)) {
        await revokeKhaltiEntitlement(intent, payment);
        await PaymentIntentModel.updateOne(
          {
            _id: intent._id,
            status: { $in: RECONCILABLE_PAYMENT_STATUSES },
          },
          {
            $set: {
              status: "REFUNDED",
              paymentInfo: payment,
              refundedAt: new Date(),
              lastReconciledAt: new Date(),
            },
            $unset: { nextReconciliationAt: 1 },
          }
        );
      } else if (status === "completed") {
        const checkedAt = new Date();
        await PaymentIntentModel.updateOne(
          {
            _id: intent._id,
            status: { $in: RECONCILABLE_PAYMENT_STATUSES },
          },
          {
            $set: {
              paymentInfo: payment,
              lastReconciledAt: checkedAt,
              nextReconciliationAt: new Date(
                checkedAt.getTime() + RECONCILIATION_INTERVAL_MS
              ),
            },
          }
        );
      } else {
        throw new Error(`Unexpected Khalti lookup status: ${status || "missing"}`);
      }
    } catch (error: any) {
      console.error(
        `Khalti refund reconciliation failed for ${intent.intentId}:`,
        error?.message ?? error
      );
      await PaymentIntentModel.updateOne(
        {
          _id: intent._id,
          status: { $in: RECONCILABLE_PAYMENT_STATUSES },
        },
        {
          $set: {
            nextReconciliationAt: new Date(Date.now() + RETRY_INTERVAL_MS),
          },
        }
      );
    }
  }
};

let reconciliationRunning = false;
scheduleJob("*/5 * * * *", async () => {
  if (reconciliationRunning) return;
  reconciliationRunning = true;
  try {
    await reconcileKhaltiRefunds();
  } catch (error: any) {
    console.error("Khalti refund reconciliation job failed:", error?.message ?? error);
  } finally {
    reconciliationRunning = false;
  }
});
