"use client";
import React, { FC, useState } from "react";
import Heading from "@/app/utils/Heading";
import Header from "@/app/components/Header";
import Footer from "@/app/components/Footer";
import { useGetMyPaymentsQuery } from "@/redux/features/payments/paymentsApi";
import Badge from "@/app/components/ui/Badge";
import { TableSkeleton } from "@/app/components/ui/Skeleton";
import EmptyState from "@/app/components/ui/EmptyState";
import { FiCreditCard } from "react-icons/fi";

type Props = {};

const statusVariant: Record<
  string,
  "default" | "success" | "warning" | "danger" | "info" | "purple"
> = {
  PENDING: "warning",
  APPROVED: "success",
  REJECTED: "danger",
};

const PaymentsPage: FC<Props> = () => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const { data, isLoading } = useGetMyPaymentsQuery(undefined, {});

  const payments = data?.payments ?? [];

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Heading
        title="My payments"
        description="Your payment history and verification status."
        keywords="Payments,History"
      />
      <Header open={open} setOpen={setOpen} activeItem={9} setRoute={setRoute} route={route} />

      <main className="container-narrow py-10">
        <div className="flex items-center gap-3 mb-8">
          <div className="w-11 h-11 rounded-2xl bg-brand-50 dark:bg-brand-950/50 flex items-center justify-center">
            <FiCreditCard size={20} className="text-brand-600 dark:text-brand-400" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold font-Josefin text-navy dark:text-white">
            My payments
          </h1>
        </div>

        {isLoading ? (
          <TableSkeleton rows={5} cols={3} />
        ) : payments.length === 0 ? (
          <EmptyState
            icon={<FiCreditCard size={28} />}
            title="No payments yet"
            description="Purchase a course to see it here."
          />
        ) : (
          <div className="space-y-4">
            {payments.map((p) => (
              <div
                key={p._id}
                className="rounded-2xl border border-surface-100 dark:border-surface-800 p-5 bg-white dark:bg-surface-900 hover:shadow-soft-sm transition-all"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-navy dark:text-white font-semibold text-[15px] font-Poppins">
                      {p.courseName}
                    </p>
                    <p className="text-surface-500 dark:text-surface-400 text-[13px] mt-0.5 font-Poppins">
                      {p.methodName} · Rs. {p.amount} · {p.transactionCode}
                    </p>
                    <p className="text-surface-400 text-[12px] mt-0.5 font-Poppins">
                      {new Date(p.createdAt).toLocaleString()}
                    </p>
                  </div>
                  <Badge variant={statusVariant[p.status] ?? "default"}>
                    {p.status.charAt(0) + p.status.slice(1).toLowerCase()}
                  </Badge>
                </div>
                {p.status === "REJECTED" && p.rejectionReason && (
                  <p className="mt-3 text-[13px] text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/40 rounded-xl px-4 py-2.5 font-Poppins">
                    Reason: {p.rejectionReason}
                  </p>
                )}
                {p.proof?.url && (
                  <details className="mt-3">
                    <summary className="cursor-pointer text-[13px] font-medium text-brand-600 dark:text-brand-400 hover:underline">
                      View proof
                    </summary>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={p.proof.url}
                      alt="payment proof"
                      className="mt-2 max-w-[280px] rounded-xl border border-surface-200 dark:border-surface-700"
                    />
                  </details>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default PaymentsPage;