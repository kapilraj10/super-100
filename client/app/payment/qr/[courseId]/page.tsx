"use client";
import React, { FC, useEffect, useState } from "react";
import useAuthState from "@/app/hooks/useAuthState";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import Heading from "@/app/utils/Heading";
import Header from "@/app/components/Header";
import Footer from "@/app/components/Footer";
import Loader from "@/app/components/Loader/Loader";
import {
  useGetActivePaymentMethodsQuery,
  useGetCoursePaymentStatusQuery,
  useGetPlanPaymentStatusQuery,
  useSubmitPaymentMutation,
  PaymentMethod,
} from "@/redux/features/payments/paymentsApi";
import { FiClock, FiUpload, FiLock, FiGrid, FiCheckCircle } from "react-icons/fi";

type Props = {};

const QrPaymentPage: FC<Props> = () => {
  const router = useRouter();
  const params: any = useParams();
  const courseId = params.courseId as string;
  const searchParams = useSearchParams();
  const isPlan = searchParams?.get("type") === "plan";
  // ?subject=Biology&subject=Physics → buying those subjects, not the whole course
  const subjectList: string[] = isPlan ? [] : searchParams?.getAll("subject") ?? [];
  const subject = subjectList.length ? subjectList.join(", ") : null;
  const { user, ready: authReady } = useAuthState();

  const { data: methodsData, isLoading: methodsLoading } =
    useGetActivePaymentMethodsQuery(undefined, {});
  const { data: statusData } = useGetCoursePaymentStatusQuery(
    { courseId, subjects: subjectList },
    { skip: !user || isPlan, refetchOnMountOrArgChange: true }
  );
  const amountDue = statusData?.coursePrice;
  useGetPlanPaymentStatusQuery(courseId, {
    skip: !user || !isPlan,
  });
  const [submitPayment, { isSuccess, error, isLoading: submitting }] =
    useSubmitPaymentMutation();

  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | null>(null);
  const [transactionCode, setTransactionCode] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [proofBase64, setProofBase64] = useState<string | null>(null);
  const [proofName, setProofName] = useState("");
  const [submitted, setSubmitted] = useState(false);

  // prefill the amount with what is due
  useEffect(() => {
    if (amountDue && !paidAmount) setPaidAmount(String(amountDue));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [amountDue]);

  useEffect(() => {
    if (isSuccess) {
      setSubmitted(true);
      toast.success("Payment submitted. It's now awaiting verification.");
    }
    if (error) {
      const errorData: any = error;
      toast.error(errorData?.data?.message || "Couldn't submit your payment. Please try again.");
    }
  }, [isSuccess, error]);

  const methods = methodsData?.paymentMethods ?? [];

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Upload an image of your payment screenshot.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("The image must be smaller than 5 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => {
      setProofBase64(reader.result as string);
      setProofName(file.name);
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async () => {
    if (!user) return;
    if (!selectedMethod) return toast.error("Select a payment method.");
    if (!transactionCode.trim())
      return toast.error("Enter the transaction or reference code.");
    if (!paidAmount || Number(paidAmount) <= 0)
      return toast.error("Enter the amount you paid.");
    if (!proofBase64) return toast.error("Upload a screenshot of your payment.");

    await submitPayment({
      ...(isPlan
        ? { planId: courseId }
        : { courseId, ...(subjectList.length ? { subjects: subjectList } : {}) }),
      methodId: selectedMethod._id,
      amount: Number(paidAmount),
      transactionCode: transactionCode.trim(),
      proof: proofBase64,
    });
  };

  const inputClass =
    "w-full h-11 px-4 rounded-xl bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 outline-none text-navy dark:text-white font-Poppins text-sm transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10";

  if (submitted) {
    return (
      <div className="min-h-screen bg-white dark:bg-surface-900">
        <Heading title="Payment pending" description="Your payment is awaiting verification." keywords="Payment,Pending" />
        <Header open={open} setOpen={setOpen} activeItem={9} setRoute={setRoute} route={route} />
        <main className="container-main py-16 min-h-[60vh] flex items-center justify-center">
          <div className="max-w-xl w-full text-center rounded-3xl border border-amber-200 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/20 p-10">
            <div className="w-16 h-16 rounded-2xl bg-amber-100 dark:bg-amber-900 flex items-center justify-center mx-auto mb-5">
              <FiClock size={28} className="text-amber-600" />
            </div>
            <h1 className="text-2xl font-bold font-Josefin text-navy dark:text-white mb-2">
              Payment pending verification
            </h1>
            <p className="text-surface-600 dark:text-surface-400 text-[15px] font-Poppins leading-relaxed">
              Your payment proof has been submitted. Please wait for admin
              verification.
            </p>
            <button
              onClick={() => router.push("/payments")}
              className="mt-6 inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-7 py-3 rounded-xl font-Poppins font-semibold text-sm transition-all shadow-brand hover:shadow-brand-lg"
            >
              <FiCheckCircle size={16} />
              View Payment History
            </button>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Heading
        title="Pay for course"
        description="Scan the QR code and submit your transaction details."
        keywords="Payment,QR,Course"
      />
      <Header open={open} setOpen={setOpen} activeItem={9} setRoute={setRoute} route={route} />

      {!authReady ? (
        <Loader />
      ) : !user ? (
        <main className="container-main py-16 min-h-[50vh] flex items-center justify-center">
          <div className="max-w-md w-full text-center">
            <p className="text-navy dark:text-white font-Poppins pb-5">
              Sign in to purchase this course.
            </p>
            <button
              onClick={() => router.push("/")}
              className="inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-7 py-3 rounded-xl font-Poppins font-semibold text-sm transition-all shadow-brand hover:shadow-brand-lg"
            >
              <FiLock size={15} />
              Sign In
            </button>
          </div>
        </main>
      ) : methodsLoading ? (
        <Loader />
      ) : methods.length === 0 ? (
        <main className="container-main py-16 min-h-[50vh] flex items-center justify-center">
          <div className="max-w-md w-full text-center">
            <p className="text-navy dark:text-white font-Poppins">
              No payment methods are available right now. Please check back soon.
            </p>
          </div>
        </main>
      ) : (
        <main className="container-narrow py-10">
          <div className="flex items-center gap-3 mb-4">
            <div className="w-11 h-11 rounded-2xl bg-brand-50 dark:bg-brand-950/50 flex items-center justify-center">
              <FiGrid size={20} className="text-brand-600 dark:text-brand-400" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-Josefin text-navy dark:text-white">
              {isPlan
                ? "Go Premium: Pay by QR"
                : subject
                  ? `Pay for ${subject}`
                  : "Pay for course"}
            </h1>
          </div>
          {!isPlan && statusData && (
            <div className="mb-5 rounded-2xl border border-brand-200 dark:border-brand-800 bg-brand-50 dark:bg-brand-950/30 px-5 py-4 font-Poppins text-sm text-navy dark:text-white">
              {statusData.status === "OWNED" ? (
                <p>You already own {subject ? "the selected subjects" : "this course"}.</p>
              ) : statusData.status === "PENDING" ? (
                <p>A payment for {subject ? "these subjects" : "this course"} is already awaiting verification.</p>
              ) : (
                <p>
                  Amount to pay:{" "}
                  <b>Rs. {statusData.coursePrice}</b>
                  {subject
                    ? ` · ${subject}`
                    : statusData.fullPrice !== undefined &&
                        statusData.fullPrice > statusData.coursePrice
                      ? ` · full course (Rs. ${statusData.fullPrice}) minus subjects you already own`
                      : " · full course, every subject"}
                </p>
              )}
            </div>
          )}
          <p className="text-surface-500 dark:text-surface-400 font-Poppins text-sm pb-8">
            Scan the QR with your banking app, complete the payment, then submit
            your transaction details below.
          </p>

          {/* step 1 — method */}
          <div className="mb-6">
            <label className="font-Poppins text-sm font-semibold text-surface-800 dark:text-surface-200">
              1. Payment Method
            </label>
            <div className="flex flex-wrap gap-2 mt-3">
              {methods.map((m) => (
                <button
                  key={m._id}
                  onClick={() => setSelectedMethod(m)}
                  className={`px-4 py-2 rounded-xl border text-[14px] font-Poppins font-medium transition-all ${
                    selectedMethod?._id === m._id
                      ? "border-brand-500 bg-brand-50 dark:bg-brand-950/40 text-brand-600 dark:text-brand-400"
                      : "border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800"
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>

          {/* step 2 — QR */}
          {selectedMethod && (
            <div className="rounded-3xl border border-surface-100 dark:border-surface-800 p-6 mb-6 bg-white dark:bg-surface-900">
              <label className="font-Poppins text-sm font-semibold text-surface-800 dark:text-surface-200">
                2. Scan this QR ({selectedMethod.name})
              </label>
              <div className="flex flex-col sm:flex-row gap-6 items-center mt-4">
                {selectedMethod.qrImage?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selectedMethod.qrImage.url}
                    alt={`${selectedMethod.name} QR`}
                    className="w-[190px] h-[190px] object-contain border border-surface-200 dark:border-surface-700 rounded-2xl p-1.5 bg-white"
                  />
                ) : null}
                <div className="text-[14px] space-y-1.5 text-navy dark:text-white font-Poppins">
                  {selectedMethod.accountName && (
                    <p>
                      <span className="text-surface-500">Account name:</span>{" "}
                      <b>{selectedMethod.accountName}</b>
                    </p>
                  )}
                  {selectedMethod.accountNumber && (
                    <p>
                      <span className="text-surface-500">Account number:</span>{" "}
                      <b>{selectedMethod.accountNumber}</b>
                    </p>
                  )}
                  {selectedMethod.instructions && (
                    <p className="text-surface-500 dark:text-surface-400 pt-2 text-[13px] leading-relaxed">
                      {selectedMethod.instructions}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* step 3 — submission form */}
          <div className="rounded-3xl border border-surface-100 dark:border-surface-800 p-6 sm:p-8 bg-white dark:bg-surface-900">
            <label className="font-Poppins text-sm font-semibold text-surface-800 dark:text-surface-200">
              3. After paying, submit your details
            </label>

            <div className="mt-5 space-y-5">
              <div>
                <label className="font-Poppins text-sm font-medium text-surface-700 dark:text-surface-300 block mb-2">
                  Transaction / Reference Code *
                </label>
                <input
                  value={transactionCode}
                  onChange={(e) => setTransactionCode(e.target.value)}
                  placeholder="e.g. 9F3K2L8Q"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="font-Poppins text-sm font-medium text-surface-700 dark:text-surface-300 block mb-2">
                  Paid Amount (NPR) *
                </label>
                <input
                  type="number"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  placeholder="e.g. 1500"
                  className={inputClass}
                />
              </div>

              <div>
                <label className="font-Poppins text-sm font-medium text-surface-700 dark:text-surface-300 block mb-2">
                  Payment Proof (screenshot) *
                </label>
                <label className="flex flex-col items-center justify-center w-full h-28 border-2 border-dashed border-surface-200 dark:border-surface-700 rounded-2xl cursor-pointer hover:border-brand-400 transition-colors">
                  <FiUpload size={20} className="text-surface-400 mb-1.5" />
                  <span className="text-[13px] font-Poppins text-surface-400">
                    Click to upload your payment screenshot
                  </span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleFile(e.target.files?.[0])}
                    className="hidden"
                  />
                </label>
                {proofName && (
                  <p className="text-emerald-600 dark:text-emerald-400 text-[13px] font-Poppins mt-1.5 flex items-center gap-1">
                    <FiCheckCircle size={13} /> {proofName} ready
                  </p>
                )}
              </div>
            </div>

            <button
              disabled={submitting}
              onClick={handleSubmit}
              className="w-full h-12 mt-7 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-Poppins font-semibold text-sm transition-all shadow-brand hover:shadow-brand-lg disabled:opacity-60 disabled:cursor-not-allowed active:scale-[0.99]"
            >
              {submitting ? "Submitting…" : "Submit Payment"}
            </button>
            <p className="text-[12px] text-surface-400 font-Poppins mt-3 text-center">
              {subject ? "Subject" : "Course"} access activates after admin verification.
            </p>
          </div>
        </main>
      )}
      <Footer />
    </div>
  );
};

export default QrPaymentPage;