"use client";
import React, { FC, useEffect, useState } from "react";
import Heading from "@/app/utils/Heading";
import Header from "@/app/components/Header";
import Footer from "@/app/components/Footer";
import Loader from "@/app/components/Loader/Loader";
import { styles } from "@/app/styles/style";
import { useGetMyPaymentsQuery } from "@/redux/features/payments/paymentsApi";

type Props = {};

const statusColor: Record<string, string> = {
  PENDING: "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-300",
  APPROVED: "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-300",
  REJECTED: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300",
};

const PaymentsPage: FC<Props> = () => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const { data, isLoading } = useGetMyPaymentsQuery(undefined, {});

  const payments = data?.payments ?? [];

  return (
    <div className="min-h-screen">
      <Heading
        title="My Payments | ELearning"
        description="Your payment history"
        keywords="Payments,History"
      />
      <Header
        open={open}
        setOpen={setOpen}
        activeItem={9}
        setRoute={setRoute}
        route={route}
      />
      <div className="w-full max-w-3xl mx-auto px-4 pt-28 pb-24">
        <h1 className={`${styles.title} !pb-6`}>My Payments</h1>
        {isLoading ? (
          <Loader />
        ) : payments.length === 0 ? (
          <p className="text-slate-500 dark:text-slate-400">
            No payments yet. Purchase a course to see it here.
          </p>
        ) : (
          <div className="space-y-3">
            {payments.map((p) => (
              <div
                key={p._id}
                className="border border-slate-200 dark:border-slate-700 rounded-xl p-4 bg-white dark:bg-slate-900"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-black dark:text-white font-semibold text-[15px]">
                      {p.courseName}
                    </p>
                    <p className="text-slate-500 dark:text-slate-400 text-[13px] mt-0.5">
                      {p.methodName} · Rs. {p.amount} · {p.transactionCode}
                    </p>
                    <p className="text-slate-400 text-[12px] mt-0.5">
                      {new Date(p.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-full text-[12px] font-semibold ${
                      statusColor[p.status]
                    }`}
                  >
                    {p.status}
                  </span>
                </div>
                {p.status === "REJECTED" && p.rejectionReason && (
                  <p className="mt-2 text-[13px] text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 rounded-lg px-3 py-2">
                    Reason: {p.rejectionReason}
                  </p>
                )}
                {p.proof?.url && (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-[13px] text-[#2190ff]">
                      View proof
                    </summary>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.proof.url}
                      alt="payment proof"
                      className="mt-2 max-w-[280px] rounded-lg border"
                    />
                  </details>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
      <Footer />
    </div>
  );
};

export default PaymentsPage;
