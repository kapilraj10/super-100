"use client";
import React, { FC, useEffect, useState } from "react";
import Protected from "../hooks/useProtected";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Loader from "../components/Loader/Loader";
import { useRouter } from "next/navigation";
import { useSelector } from "react-redux";
import {
  useGetPlansQuery,
  useGetSubscriptionQuery,
} from "@/redux/features/subscriptions/subscriptionsApi";
import Badge from "../components/ui/Badge";
import { FiCheck, FiZap, FiAward } from "react-icons/fi";

type Props = {};

const PlansPage: FC<Props> = () => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const { user } = useSelector((state: any) => state.auth);
  const { data: plansData, isLoading } = useGetPlansQuery(undefined, {});
  const { data: subData, refetch: refetchSub } = useGetSubscriptionQuery(undefined, {});

  const plans: any[] = plansData?.plans ?? [];
  const subscription = subData?.subscription;
  const isActive = subscription && new Date(subscription.endDate) > new Date();

  useEffect(() => {
    void refetchSub();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleSubscribe = (planId: string) => {
    router.push(`/payment/qr/${planId}?type=plan`);
  };

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Protected>
        <Heading
          title="Plans - Super100"
          description="Unlock all premium quizzes"
          keywords="Plans,Premium,Subscription"
        />
        <Header open={open} setOpen={setOpen} activeItem={8} setRoute={setRoute} route={route} />

        <main className="container-main py-10">
          <div className="text-center mb-10">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400 text-xs font-semibold font-Poppins mb-4">
              <FiZap size={14} />
              Go Premium
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold font-Josefin text-surface-900 dark:text-white">
              Choose your <span className="text-gradient">Plan</span>
            </h1>
            <p className="mt-3 text-surface-500 dark:text-surface-400 font-Poppins">
              Get unlimited access to every quiz, including premium sets.
            </p>
          </div>

          {isActive && (
            <div className="mx-auto max-w-md rounded-2xl bg-gradient-to-r from-brand-600 to-purple-600 text-white p-6 mb-10 flex items-center gap-4 shadow-brand-lg">
              <div className="w-11 h-11 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <FiAward size={22} />
              </div>
              <div>
                <p className="font-Poppins font-bold text-base">Active Subscription</p>
                <p className="font-Poppins text-white/85 mt-0.5 text-sm">
                  {subscription.plan?.name} · valid until{" "}
                  {new Date(subscription.endDate).toLocaleDateString()}
                </p>
              </div>
            </div>
          )}

          {isLoading ? (
            <Loader />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pb-10 items-stretch max-w-5xl mx-auto">
              {plans.map((plan) => {
                const isCurrent = isActive && subscription.plan?._id === plan._id;
                const popular = plan.isPopular;
                return (
                  <div
                    key={plan._id}
                    className={`relative flex flex-col rounded-3xl border p-7 transition-all ${
                      popular
                        ? "border-brand-500 shadow-brand-lg dark:shadow-brand-lg ring-1 ring-brand-500/20 bg-white dark:bg-surface-900"
                        : "border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 hover:shadow-soft-lg"
                    }`}
                  >
                    {popular && (
                      <span className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1.5 rounded-full bg-gradient-to-r from-brand-600 to-purple-600 text-white text-[11px] font-Poppins font-bold uppercase tracking-wide shadow-brand">
                        Most Popular
                      </span>
                    )}
                    <div className="flex items-center justify-between mb-1">
                      <h3 className="font-Poppins font-bold text-surface-900 dark:text-white text-lg">
                        {plan.name}
                      </h3>
                      {popular && <FiAward className="text-amber-500" size={18} />}
                    </div>
                    <div className="py-3 flex items-end gap-1.5">
                      <span className="font-Poppins font-extrabold text-surface-900 dark:text-white text-[34px] leading-none">
                        Rs. {plan.price}
                      </span>
                      <span className="font-Poppins text-surface-400 text-[13px] pb-1.5">
                        / {plan.durationDays} days
                      </span>
                    </div>
                    <p className="font-Poppins text-[13.5px] text-surface-500 dark:text-surface-400 mb-5 whitespace-pre-line flex-1">
                      {plan.description || "Full access to premium quizzes."}
                    </p>
                    <ul className="space-y-2.5 mb-7">
                      {(plan.features ?? []).map((f: string) => (
                        <li
                          key={f}
                          className="font-Poppins text-[13.5px] text-surface-600 dark:text-surface-300 flex gap-2.5"
                        >
                          <span className="mt-0.5 w-4.5 h-4.5 rounded-full bg-emerald-100 dark:bg-emerald-950 flex items-center justify-center shrink-0">
                            <FiCheck size={11} className="text-emerald-600" />
                          </span>
                          {f}
                        </li>
                      ))}
                    </ul>
                    <button
                      onClick={() => handleSubscribe(plan._id)}
                      disabled={isCurrent}
                      className={`w-full h-11 rounded-xl font-Poppins text-sm font-semibold transition-all active:scale-[0.98] ${
                        popular
                          ? "bg-brand-600 text-white hover:bg-brand-700 shadow-brand hover:shadow-brand-lg"
                          : "border border-brand-500 text-brand-600 dark:text-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/40"
                      } disabled:opacity-60 disabled:cursor-not-allowed`}
                    >
                      {isCurrent ? "Current Plan" : isActive ? "Switch Plan" : "Subscribe"}
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </main>
        <Footer />
      </Protected>
    </div>
  );
};

export default PlansPage;