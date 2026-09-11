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
    <div className="min-h-screen bg-white dark:bg-surface-900 flex items-center justify-center px-5">
      <div className="max-w-md w-full rounded-3xl border border-surface-100 dark:border-surface-800 p-8 text-center shadow-soft-lg dark:shadow-none bg-white dark:bg-surface-900">
        <div className="w-14 h-14 rounded-2xl bg-red-50 dark:bg-red-950/40 flex items-center justify-center mx-auto mb-5">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" className="text-red-500">
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="2" />
            <path d="M15 9l-6 6M9 9l6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </div>
        <h1 className="text-2xl font-bold font-Josefin text-surface-900 dark:text-white">
          Payment could not be confirmed
        </h1>
        <p className="mt-2 text-sm text-surface-500 dark:text-surface-400 font-Poppins leading-relaxed">
          We couldn&apos;t verify this Khalti transaction automatically. You can
          retry from the {isSubscription ? "plans page" : "course page"}.
        </p>
        <div className="mt-6">
          {isSubscription ? (
            <Link
              href="/plans"
              className="inline-block rounded-xl bg-brand-600 hover:bg-brand-700 px-6 py-2.5 font-Poppins text-sm font-semibold text-white transition-all shadow-brand hover:shadow-brand-lg"
            >
              Back to plans
            </Link>
          ) : courseId ? (
            <Link
              href={`/course/${courseId}`}
              className="inline-block rounded-xl bg-brand-600 hover:bg-brand-700 px-6 py-2.5 font-Poppins text-sm font-semibold text-white transition-all shadow-brand hover:shadow-brand-lg"
            >
              Back to course
            </Link>
          ) : (
            <Link
              href="/courses"
              className="inline-block rounded-xl bg-brand-600 hover:bg-brand-700 px-6 py-2.5 font-Poppins text-sm font-semibold text-white transition-all shadow-brand hover:shadow-brand-lg"
            >
              Browse courses
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

export default KhaltiPaymentCallbackPage;
