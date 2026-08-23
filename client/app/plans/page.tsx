"use client";
import React, { FC, useEffect, useState } from "react";
import Protected from "../hooks/useProtected";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Loader from "../components/Loader/Loader";
import { styles } from "../styles/style";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { useSelector } from "react-redux";
import {
  useGetPlansQuery,
  useGetSubscriptionQuery,
  useInitiateKhaltiSubscriptionMutation,
} from "@/redux/features/subscriptions/subscriptionsApi";

type Props = {};

const PlansPage: FC<Props> = (props) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const { user } = useSelector((state: any) => state.auth);
  const { data: plansData, isLoading } = useGetPlansQuery(undefined, {});
  const { data: subData, refetch: refetchSub } = useGetSubscriptionQuery(undefined, {});
  const [initiatePayment] = useInitiateKhaltiSubscriptionMutation();

  const plans: any[] = plansData?.plans ?? [];
  const subscription = subData?.subscription;
  const isActive =
    subscription && new Date(subscription.endDate) > new Date();

  useEffect(() => {
    void refetchSub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubscribe = async (planId: string) => {
    try {
      const result = await initiatePayment(planId).unwrap();
      if (typeof window !== "undefined") {
        localStorage.setItem("khalti_plan_id", planId);
      }
      window.location.href = result.payment_url;
    } catch (err: any) {
      toast.error(err?.data?.message || "Could not start the payment.");
    }
  };

  return (
    <div className="min-h-screen">
      <Protected>
        <Heading
          title={`Plans - ELearning`}
          description="Unlock all premium quizzes"
          keywords="Plans,Premium,Subscription"
        />
        <Header
          open={open}
          setOpen={setOpen}
          activeItem={8}
          setRoute={setRoute}
          route={route}
        />
        <div className="mx-auto max-w-[1000px] px-4 py-8">
          <h1 className={`${styles.title} !text-[28px]`}>
            Go Premium 🚀
          </h1>
          <p className="text-center font-Poppins text-black/60 dark:text-white/60 pb-6">
            Get unlimited access to every quiz, including premium sets.
          </p>

          {isActive ? (
            <div className="mx-auto max-w-md rounded-2xl bg-gradient-to-r from-[#2190ff] to-[#0b63d0] text-white p-6 mb-8 shadow-lg">
              <p className="font-Poppins font-bold text-[18px]">
                ✨ Active Subscription
              </p>
              <p className="font-Poppins text-white/85 mt-1 text-[14px]">
                {subscription.plan?.name} · valid until{" "}
                {new Date(subscription.endDate).toLocaleDateString()}
              </p>
            </div>
          ) : null}

          {isLoading ? (
            <Loader />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pb-10 items-stretch">
              {plans.map((plan) => {
                const isCurrent =
                  isActive && subscription.plan?._id === plan._id;
                return (
                  <div
                    key={plan._id}
                    className={`flex flex-col rounded-2xl border p-6 transition ${
                      plan.isPopular
                        ? "border-[#2190ff] shadow-lg relative bg-white dark:bg-slate-900"
                        : "border-black/10 dark:border-white/10 bg-white dark:bg-slate-900"
                    }`}
                  >
                    {plan.isPopular ? (
                      <span className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-1 rounded-full bg-[#2190ff] text-white text-[11px] font-Poppins font-bold uppercase tracking-wide">
                        Most Popular
                      </span>
                    ) : null}
                    <h3 className="font-Poppins font-bold text-black dark:text-white text-[18px]">
                      {plan.name}
                    </h3>
                    <div className="py-3 flex items-end gap-1">
                      <span className="font-Poppins font-extrabold text-black dark:text-white text-[32px] leading-none">
                        Rs. {plan.price}
                      </span>
                      <span className="font-Poppins text-black/40 dark:text-white/40 text-[13px] pb-1">
                        / {plan.durationDays} days
                      </span>
                    </div>
                    <p className="font-Poppins text-[13.5px] text-black/60 dark:text-white/60 mb-5 whitespace-pre-line flex-1">
                      {plan.description || "Full access to premium quizzes."}
                    </p>
                    <ul className="space-y-1.5 mb-6">
                      {(plan.features ?? []).map((f: string) => (
                        <li
                          key={f}
                          className="font-Poppins text-[13.5px] text-black/70 dark:text-white/70 flex gap-2"
                        >
                          <span className="text-green-500">✓</span> {f}
                        </li>
                      ))}
                    </ul>
                    <button
                      onClick={() => void handleSubscribe(plan._id)}
                      disabled={isCurrent}
                      className={`${styles.button} ${
                        plan.isPopular ? "" : "!bg-transparent !border !border-[#2190ff] !text-[#2190ff]"
                      }`}
                    >
                      {isCurrent
                        ? "Current Plan"
                        : isActive
                          ? "Switch Plan"
                          : "Subscribe"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <Footer />
      </Protected>
    </div>
  );
};

export default PlansPage;
