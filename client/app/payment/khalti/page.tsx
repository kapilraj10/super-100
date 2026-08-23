"use client";

import Loader from "@/app/components/Loader/Loader";
import { useLoadUserQuery } from "@/redux/features/api/apiSlice";
import { useCreateOrderMutation } from "@/redux/features/orders/ordersApi";
import { useCreateSubscriptionMutation } from "@/redux/features/subscriptions/subscriptionsApi";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import React, { useEffect, useMemo, useState } from "react";
import { toast } from "react-hot-toast";

const KhaltiPaymentCallbackPage = () => {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { refetch } = useLoadUserQuery(undefined, {});
  const [createOrder] = useCreateOrderMutation();
  const [createSubscription] = useCreateSubscriptionMutation();
  const [isProcessing, setIsProcessing] = useState(true);
  const [isSuccess, setIsSuccess] = useState(false);

  const paymentStatus = searchParams?.get("status") || "";
  const pidx = searchParams?.get("pidx") || "";
  const transactionId =
    searchParams?.get("transaction_id") ||
    searchParams?.get("txnId") ||
    searchParams?.get("tidx") ||
    "";
  // subscription payments return with ?type=subscription
  const isSubscription =
    (searchParams?.get("type") || "").toLowerCase() === "subscription";

  const courseId = useMemo(() => {
    if (isSubscription) return "";

    const fromPurchaseOrder = searchParams?.get("purchase_order_id") || "";
    if (fromPurchaseOrder) {
      return fromPurchaseOrder.split("-")[0];
    }

    if (typeof window !== "undefined") {
      return localStorage.getItem("khalti_course_id") || "";
    }

    return "";
  }, [searchParams]);

  const planId = useMemo(() => {
    if (!isSubscription) return "";
    if (typeof window !== "undefined") {
      return localStorage.getItem("khalti_plan_id") || "";
    }
    return "";
  }, [isSubscription]);

  useEffect(() => {
    let isMounted = true;

    const completePayment = async () => {
      try {
        if ((!isSubscription && !courseId) || (isSubscription && !planId) || !pidx) {
          toast.error("Payment data is incomplete. Please try again.");
          if (isMounted) {
            setIsProcessing(false);
          }
          return;
        }

        if (paymentStatus.toLowerCase() !== "completed") {
          toast.error("Payment was not completed.");
          if (isMounted) {
            setIsProcessing(false);
          }
          return;
        }

        if (isSubscription) {
          await createSubscription({
            planId,
            payment_info: {
              provider: "khalti",
              pidx,
              transaction_id: transactionId,
            },
          }).unwrap();

          await refetch();

          if (typeof window !== "undefined") {
            localStorage.removeItem("khalti_plan_id");
          }
        } else {
          await createOrder({
            courseId,
            payment_info: {
              provider: "khalti",
              pidx,
              transaction_id: transactionId,
            },
          }).unwrap();

          await refetch();

          if (typeof window !== "undefined") {
            localStorage.removeItem("khalti_course_id");
          }
        }

        if (isMounted) {
          setIsSuccess(true);
          setIsProcessing(false);
        }

        toast.success(
          isSubscription
            ? "Subscription activated!"
            : "Payment successful. Redirecting to your course...",
        );
        if (isMounted && !isSubscription) {
          router.replace(`/course-access/${courseId}`);
        }
      } catch (error: any) {
        const message =
          error?.data?.message ||
          "Unable to verify payment. Please contact support.";
        toast.error(message);
        if (isMounted) {
          setIsProcessing(false);
        }
      }
    };

    completePayment();

    return () => {
      isMounted = false;
    };
  }, [
    courseId,
    planId,
    isSubscription,
    createOrder,
    createSubscription,
    paymentStatus,
    pidx,
    refetch,
    router,
    transactionId,
  ]);

  if (isProcessing) {
    return <Loader />;
  }

  if (isSuccess) {
    return null;
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-5">
      <div className="max-w-md w-full rounded-lg border border-gray-200 p-6 text-center shadow-sm dark:border-gray-700">
        <h1 className="text-2xl font-semibold text-black dark:text-white">
          Payment could not be confirmed
        </h1>
        <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
          We couldn&apos;t verify this Khalti transaction automatically. You can
          retry from the{" "}
          {isSubscription ? "plans page" : "course page"}.
        </p>
        {isSubscription ? (
          <Link
            href="/plans"
            className="inline-block mt-4 rounded bg-red-500 px-4 py-2 text-white"
          >
            Back to plans
          </Link>
        ) : courseId ? (
          <Link
            href={`/course/${courseId}`}
            className="inline-block mt-4 rounded bg-red-500 px-4 py-2 text-white"
          >
            Back to course
          </Link>
        ) : (
          <Link
            href="/courses"
            className="inline-block mt-4 rounded bg-red-500 px-4 py-2 text-white"
          >
            Browse courses
          </Link>
        )}
      </div>
    </div>
  );
};

export default KhaltiPaymentCallbackPage;
