"use client";
import React, { FC, useEffect, useState } from "react";
import toast from "react-hot-toast";
import {
  useApprovePaymentMutation,
  useDeletePaymentMutation,
  useGetAdminPaymentsQuery,
  useRejectPaymentMutation,
} from "@/redux/features/payments/paymentsApi";

const statusTabs = ["ALL", "PENDING", "APPROVED", "REJECTED"];
const PAGE_SIZE = 10;

const statusColor: Record<string, string> = {
  PENDING: "bg-yellow-100 text-yellow-700",
  APPROVED: "bg-green-100 text-green-700",
  REJECTED: "bg-red-100 text-red-700",
};

const AdminPayments: FC = () => {
  const [status, setStatus] = useState("PENDING");
  const [page, setPage] = useState(1);
  const [q, setQ] = useState("");
  const [query, setQuery] = useState("");
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<any>(null);
  const [rejectReason, setRejectReason] = useState("");

  const filters = {
    status: status === "ALL" ? undefined : status,
    q: query || undefined,
    page,
  };
  const { currentData: data, isLoading, isFetching, refetch } =
    useGetAdminPaymentsQuery(filters, {});

  useEffect(() => {
    if (data?.pagination && data.pagination.page !== page) {
      setPage(data.pagination.page);
    }
  }, [data?.pagination, page]);

  const [approvePayment, { isLoading: approving }] =
    useApprovePaymentMutation();
  const [rejectPayment, { isLoading: rejecting }] = useRejectPaymentMutation();
  const [deletePayment, { isLoading: deleting }] = useDeletePaymentMutation();

  const payments = data?.payments ?? [];
  const stats = data?.stats;
  const totalPayments = data?.pagination?.total ?? 0;
  const totalPages = data?.pagination?.totalPages ?? 1;
  const currentPage = data?.pagination?.page ?? page;

  const handleApprove = async (p: any) => {
    if (
      !window.confirm(
        `Approve payment ${p.transactionCode}?\n\nStudent: ${p.userName} (${p.userEmail})\n${p.itemType === "PLAN" ? "Plan" : "Course"}: ${p.itemName ?? p.courseName}\nPaid: Rs. ${p.amount}${p.itemPrice != null ? `  ·  Price: Rs. ${p.itemPrice}` : ""}`,
      )
    )
      return;
    try {
      await approvePayment(p._id).unwrap();
      toast.success("Payment approved. The student now has access.");
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not approve");
    }
  };

  const handleDelete = async (p: any) => {
    const warning =
      p.status === "APPROVED"
        ? "\n\nThis only deletes the payment record. The student keeps the course access it gave."
        : "";
    if (
      !window.confirm(
        `Delete payment ${p.transactionCode} (${p.userName}, ${p.itemName ?? p.courseName})? This cannot be undone.${warning}`,
      )
    )
      return;
    try {
      await deletePayment(p._id).unwrap();
      toast.success("Payment deleted.");
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not delete");
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim())
      return toast.error("Enter a reason for rejecting this payment.");
    try {
      await rejectPayment({ id: rejectTarget._id, reason: rejectReason.trim() })
        .unwrap();
      toast.success("Payment rejected.");
      setRejectTarget(null);
      setRejectReason("");
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not reject");
    }
  };

  return (
    <div className="w-[90%] m-auto mt-8 pb-16">
      <h1 className="text-[25px] font-Poppins font-[500] text-black dark:text-white">
        Payment verification
      </h1>

      {/* stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
        <div className="border border-surface-200 dark:border-surface-700 rounded-xl p-4 bg-white dark:bg-surface-900">
          <p className="text-[13px] text-surface-500">Pending</p>
          <p className="text-[22px] font-semibold text-yellow-600">
            {stats?.pendingCount ?? "-"}
          </p>
        </div>
        <div className="border border-surface-200 dark:border-surface-700 rounded-xl p-4 bg-white dark:bg-surface-900">
          <p className="text-[13px] text-surface-500">Approved</p>
          <p className="text-[22px] font-semibold text-green-600">
            {stats?.approvedCount ?? "-"}
          </p>
        </div>
        <div className="border border-surface-200 dark:border-surface-700 rounded-xl p-4 bg-white dark:bg-surface-900">
          <p className="text-[13px] text-surface-500">Rejected</p>
          <p className="text-[22px] font-semibold text-red-600">
            {stats?.rejectedCount ?? "-"}
          </p>
        </div>
        <div className="border border-surface-200 dark:border-surface-700 rounded-xl p-4 bg-white dark:bg-surface-900">
          <p className="text-[13px] text-surface-500">Revenue (approved)</p>
          <p className="text-[22px] font-semibold text-black dark:text-white">
            Rs. {stats?.totalRevenue?.toLocaleString() ?? "-"}
          </p>
        </div>
      </div>

      {/* filters */}
      <div className="flex flex-wrap items-center gap-2 mt-6">
        {statusTabs.map((t) => (
          <button
            key={t}
            onClick={() => {
              setStatus(t);
              setPage(1);
            }}
            className={`px-4 py-1.5 rounded-full text-[13px] font-medium ${
              status === t
                ? "bg-brand-600 text-white"
                : "border border-surface-300 dark:border-surface-600 text-black dark:text-white"
            }`}
          >
            {t.charAt(0) + t.slice(1).toLowerCase()}
          </button>
        ))}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(q.trim());
            setPage(1);
          }}
          className="flex gap-2 ml-auto"
        >
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search by code, student or course"
            className="border rounded-lg px-3 py-1.5 text-[13px] bg-transparent text-black dark:text-white border-surface-300 dark:border-surface-600 w-[240px]"
          />
          <button className="bg-surface-800 hover:bg-surface-700 text-white px-4 py-1.5 rounded-lg text-[13px]">
            Search
          </button>
        </form>
      </div>

      {/* table */}
      {isLoading || (!data && isFetching) ? (
        <p className="text-surface-500 mt-6">Loading…</p>
      ) : payments.length === 0 ? (
        <p className="text-surface-500 dark:text-surface-400 mt-6">
          No payments found.
        </p>
      ) : (
        <div className="overflow-x-auto mt-4 border border-surface-200 dark:border-surface-700 rounded-xl">
          <table className="w-full text-[13px]">
            <thead className="bg-surface-50 dark:bg-surface-800 text-left text-surface-500">
              <tr>
                <th className="px-3 py-2.5">Date</th>
                <th className="px-3 py-2.5">Student</th>
                <th className="px-3 py-2.5">Course</th>
                <th className="px-3 py-2.5">Method</th>
                <th className="px-3 py-2.5">Amount</th>
                <th className="px-3 py-2.5">Transaction code</th>
                <th className="px-3 py-2.5">Status</th>
                <th className="px-3 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-surface-900">
              {payments.map((p: any) => (
                <tr
                  key={p._id}
                  className="border-t border-surface-200 dark:border-surface-700"
                >
                  <td className="px-3 py-2.5 text-surface-500 whitespace-nowrap">
                    {new Date(p.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-3 py-2.5 text-black dark:text-white">
                    {p.userName}
                    <span className="block text-[12px] text-surface-400">
                      {p.userEmail}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-black dark:text-white min-w-[200px] max-w-[280px]">
                    <div className="flex items-start gap-2">
                      {p.itemThumbnail && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={p.itemThumbnail}
                          alt=""
                          className="w-12 h-8 rounded object-cover shrink-0 mt-0.5"
                        />
                      )}
                      <div className="min-w-0">
                        <span className="block text-[10px] uppercase tracking-wide text-surface-400">
                          {p.itemType === "PLAN" ? "Quiz plan" : "Course"}
                        </span>
                        <span className="block font-semibold break-words">
                          {p.itemName ?? p.courseName}
                        </span>
                        {p.itemSubjects?.length > 0 && (
                          <span className="block text-[11px] text-surface-500">
                            Subjects: {p.itemSubjects.join(", ")}
                          </span>
                        )}
                        {p.itemPrice != null && (
                          <span className="block text-[11px] text-surface-500">
                            Price Rs. {Number(p.itemPrice).toLocaleString()}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-surface-500">
                    {p.methodName}
                  </td>
                  <td className="px-3 py-2.5 text-black dark:text-white font-semibold whitespace-nowrap">
                    Rs. {p.amount.toLocaleString()}
                    {p.status === "PENDING" &&
                      p.itemPrice != null &&
                      !(p.itemSubjects?.length > 0) &&
                      Number(p.amount) !== Number(p.itemPrice) && (
                        <span className="block text-[11px] font-normal text-amber-600">
                          ≠ price Rs. {Number(p.itemPrice).toLocaleString()}
                        </span>
                      )}
                  </td>
                  <td className="px-3 py-2.5 font-mono text-[12px] text-black dark:text-white">
                    {p.transactionCode}
                  </td>
                  <td className="px-3 py-2.5">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                        statusColor[p.status]
                      }`}
                    >
                      {p.status.charAt(0) + p.status.slice(1).toLowerCase()}
                    </span>
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex justify-end gap-1.5 flex-wrap">
                      {p.proof?.url && (
                        <button
                          onClick={() => setProofUrl(p.proof.url)}
                          className="text-[12px] px-2.5 py-1 rounded-lg border border-surface-300 dark:border-surface-600 text-black dark:text-white"
                        >
                          Proof
                        </button>
                      )}
                      {p.status === "PENDING" && (
                        <>
                          <button
                            disabled={approving}
                            onClick={() => handleApprove(p)}
                            className="text-[12px] px-2.5 py-1 rounded-lg bg-green-600 hover:bg-green-700 disabled:opacity-60 text-white"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => setRejectTarget(p)}
                            className="text-[12px] px-2.5 py-1 rounded-lg bg-red-600 hover:bg-red-700 text-white"
                          >
                            Reject
                          </button>
                        </>
                      )}
                      <button
                        disabled={deleting}
                        onClick={() => handleDelete(p)}
                        className="text-[12px] px-2.5 py-1 rounded-lg border border-red-300 text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-60"
                      >
                        Delete
                      </button>
                    </div>
                    {p.rejectionReason && (
                      <span className="block text-right text-[11px] text-red-500 max-w-[180px] truncate ml-auto">
                        {p.rejectionReason}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPayments > PAGE_SIZE && (
        <div className="flex items-center justify-between gap-3 mt-4 text-[13px] text-surface-500">
          <span>
            Showing {(currentPage - 1) * PAGE_SIZE + 1}–
            {Math.min(currentPage * PAGE_SIZE, totalPayments)} of{" "}
            {totalPayments} payments
          </span>
          <div className="flex items-center gap-1">
            <button
              disabled={currentPage <= 1 || isFetching}
              onClick={() => setPage((current) => Math.max(1, current - 1))}
              className="px-3 py-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 disabled:opacity-40"
            >
              Previous
            </button>
            <span className="px-2">
              {currentPage}/{totalPages}
            </span>
            <button
              disabled={currentPage >= totalPages || isFetching}
              onClick={() =>
                setPage((current) => Math.min(totalPages, current + 1))
              }
              className="px-3 py-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* proof modal */}
      {proofUrl && (
        <div
          onClick={() => setProofUrl(null)}
          className="fixed inset-0 z-[9999] bg-black/70 flex items-center justify-center p-6 cursor-pointer"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={proofUrl}
            alt="payment proof"
            className="max-w-full max-h-full object-contain rounded-lg"
          />
        </div>
      )}

      {/* reject modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-[9999] bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white dark:bg-surface-900 rounded-xl w-full max-w-sm p-6">
            <h3 className="text-[16px] font-semibold text-black dark:text-white pb-2">
              Reject {rejectTarget.transactionCode}
            </h3>
            <p className="text-[13px] text-surface-500 pb-3">
              The student will see this reason and can resubmit.
            </p>
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              rows={3}
              placeholder="e.g. Transaction could not be verified"
              className="w-full mb-4 border rounded-lg px-3 py-2 text-[14px] bg-transparent text-black dark:text-white border-surface-300 dark:border-surface-600"
            />
            <div className="flex gap-2">
              <button
                disabled={rejecting}
                onClick={handleReject}
                className="flex-1 bg-red-600 hover:bg-red-700 disabled:opacity-60 text-white py-2.5 rounded-lg font-semibold text-[14px]"
              >
                {rejecting ? "Rejecting…" : "Reject"}
              </button>
              <button
                onClick={() => setRejectTarget(null)}
                className="flex-1 border border-surface-300 dark:border-surface-600 text-black dark:text-white py-2.5 rounded-lg font-semibold text-[14px]"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AdminPayments;
