"use client";
import React, { FC, useEffect, useState } from "react";
import { useRouter, useParams, useSearchParams } from "next/navigation";
import toast from "react-hot-toast";
import Heading from "@/app/utils/Heading";
import Header from "@/app/components/Header";
import Footer from "@/app/components/Footer";
import Loader from "@/app/components/Loader/Loader";
import { styles } from "@/app/styles/style";
import {
  useGetActivePaymentMethodsQuery,
  useGetCoursePaymentStatusQuery,
  useGetPlanPaymentStatusQuery,
  useSubmitPaymentMutation,
  PaymentMethod,
} from "@/redux/features/payments/paymentsApi";
import { useSelector } from "react-redux";

type Props = {};

const QrPaymentPage: FC<Props> = () => {
  const router = useRouter();
  const params: any = useParams();
  const courseId = params.courseId as string;
  const searchParams = useSearchParams();
  const isPlan = searchParams?.get("type") === "plan";
  const { user } = useSelector((state: any) => state.auth);

  const { data: methodsData, isLoading: methodsLoading } =
    useGetActivePaymentMethodsQuery(undefined, {});
  useGetCoursePaymentStatusQuery(courseId, {
    skip: !user || isPlan,
  });
  useGetPlanPaymentStatusQuery(courseId, {
    skip: !user || !isPlan,
  });
  const [submitPayment, { isSuccess, error, isLoading: submitting }] =
    useSubmitPaymentMutation();

  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod | null>(
    null,
  );
  const [transactionCode, setTransactionCode] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [proofBase64, setProofBase64] = useState<string | null>(null);
  const [proofName, setProofName] = useState("");
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (isSuccess) {
      setSubmitted(true);
      toast.success("Payment submitted — pending verification");
    }
    if (error) {
      const errorData: any = error;
      toast.error(errorData?.data?.message || "Could not submit payment");
    }
  }, [isSuccess, error]);

  const methods = methodsData?.paymentMethods ?? [];

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please upload an image screenshot");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5MB");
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
    if (!selectedMethod) return toast.error("Select a payment method");
    if (!transactionCode.trim())
      return toast.error("Enter the transaction / reference code");
    if (!paidAmount || Number(paidAmount) <= 0)
      return toast.error("Enter the amount you paid");
    if (!proofBase64) return toast.error("Upload the payment proof screenshot");

    await submitPayment({
      ...(isPlan ? { planId: courseId } : { courseId }),
      methodId: selectedMethod._id,
      amount: Number(paidAmount),
      transactionCode: transactionCode.trim(),
      proof: proofBase64,
    });
  };

  if (submitted) {
    return (
      <div className="min-h-screen">
        <Heading title="Payment Pending | ELearning" description="Payment pending verification" keywords="Payment,Pending" />
        <Header
          open={open}
          setOpen={setOpen}
          activeItem={9}
          setRoute={setRoute}
          route={route}
        />
        <div className="w-full max-w-xl mx-auto px-4 pt-32 pb-24 text-center">
          <div className="bg-yellow-50 dark:bg-yellow-900/20 border border-yellow-300 rounded-2xl p-8">
            <p className="text-[40px]">⏳</p>
            <h1 className={`${styles.title} !text-[22px] !pb-2`}>
              Payment Status: Pending
            </h1>
            <p className="text-black dark:text-white text-[15px]">
              Your payment proof has been submitted. Please wait for admin
              verification.
            </p>
            <button
              onClick={() => router.push("/payments")}
              className="mt-6 bg-[#2190ff] hover:bg-[#147dd8] text-white px-6 py-2.5 rounded-lg font-semibold"
            >
              View payment history
            </button>
          </div>
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Heading
        title="Pay for Course | ELearning"
        description="Scan the QR and submit your transaction details"
        keywords="Payment,QR,Course"
      />
      <Header
        open={open}
        setOpen={setOpen}
        activeItem={9}
        setRoute={setRoute}
        route={route}
      />
      {!user ? (
        <div className="w-full max-w-md mx-auto px-4 pt-40 pb-24 text-center">
          <p className="text-black dark:text-white pb-4">
            Please log in to purchase this course.
          </p>
          <button
            onClick={() => router.push("/")}
            className={`${styles.button}`}
          >
            Go to login
          </button>
        </div>
      ) : methodsLoading ? (
        <Loader />
      ) : methods.length === 0 ? (
        <div className="w-full max-w-md mx-auto px-4 pt-40 pb-24 text-center">
          <p className="text-black dark:text-white">
            No payment methods are available right now. Please check back soon.
          </p>
        </div>
      ) : (
        <div className="w-full max-w-2xl mx-auto px-4 pt-28 pb-20">
          <h1 className={`${styles.title} !pb-1`}>
            {isPlan ? "Go Premium — Pay via QR" : "Pay for Course"}
          </h1>
          <p className="text-slate-500 dark:text-slate-400 pb-6 text-[14px]">
            Scan the QR with your banking app, complete the payment, then submit
            your transaction details below.
          </p>

          {/* step 1 — method */}
          <div className="mb-6">
            <label className={`${styles.label}`}>1. Payment Method</label>
            <div className="flex flex-wrap gap-2 mt-2">
              {methods.map((m) => (
                <button
                  key={m._id}
                  onClick={() => setSelectedMethod(m)}
                  className={`px-4 py-2 rounded-lg border text-[14px] font-medium transition ${
                    selectedMethod?._id === m._id
                      ? "border-[#2190ff] bg-[#2190ff]/10 text-[#147dd8]"
                      : "border-slate-300 dark:border-slate-600 text-black dark:text-white"
                  }`}
                >
                  {m.name}
                </button>
              ))}
            </div>
          </div>

          {/* step 2 — QR */}
          {selectedMethod && (
            <div className="border border-slate-200 dark:border-slate-700 rounded-2xl p-5 mb-6 bg-white dark:bg-slate-900">
              <label className={`${styles.label}`}>
                2. Scan this QR ({selectedMethod.name})
              </label>
              <div className="flex flex-col sm:flex-row gap-5 items-center mt-3">
                {selectedMethod.qrImage?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={selectedMethod.qrImage.url}
                    alt={`${selectedMethod.name} QR`}
                    className="w-[190px] h-[190px] object-contain border rounded-lg p-1"
                  />
                ) : null}
                <div className="text-[14px] space-y-1 text-black dark:text-white">
                  {selectedMethod.accountName && (
                    <p>
                      <span className="text-slate-500">Account name:</span>{" "}
                      <b>{selectedMethod.accountName}</b>
                    </p>
                  )}
                  {selectedMethod.accountNumber && (
                    <p>
                      <span className="text-slate-500">Account number:</span>{" "}
                      <b>{selectedMethod.accountNumber}</b>
                    </p>
                  )}
                  {selectedMethod.instructions && (
                    <p className="text-slate-500 pt-2 text-[13px]">
                      {selectedMethod.instructions}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* step 3 — submission form */}
          <div className="border border-slate-200 dark:border-slate-700 rounded-2xl p-5 bg-white dark:bg-slate-900">
            <label className={`${styles.label}`}>
              3. After paying, submit your details
            </label>

            <div className="mt-4">
              <label className={`${styles.label}`}>
                Transaction / Reference Code *
              </label>
              <input
                value={transactionCode}
                onChange={(e) => setTransactionCode(e.target.value)}
                placeholder="e.g. 9F3K2L8Q"
                className={`${styles.input}`}
              />
            </div>

            <div className="mt-4">
              <label className={`${styles.label}`}>Paid Amount (NPR) *</label>
              <input
                type="number"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder="e.g. 1500"
                className={`${styles.input}`}
              />
            </div>

            <div className="mt-4">
              <label className={`${styles.label}`}>
                Payment Proof (screenshot) *
              </label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => handleFile(e.target.files?.[0])}
                className="block w-full text-[14px] text-black dark:text-white file:mr-3 file:py-2 file:px-4 file:rounded-lg file:border-0 file:bg-[#2190ff] file:text-white file:cursor-pointer cursor-pointer"
              />
              {proofName && (
                <p className="text-green-600 text-[13px] mt-1">
                  ✓ {proofName} ready
                </p>
              )}
            </div>

            <button
              disabled={submitting}
              onClick={handleSubmit}
              className={`${
                submitting ? "opacity-60" : ""
              } ${styles.button} w-full mt-6 !rounded-lg`}
            >
              {submitting ? "Submitting..." : "Submit Payment"}
            </button>
            <p className="text-[12px] text-slate-400 mt-2 text-center">
              Course access activates after admin verification.
            </p>
          </div>
        </div>
      )}
      <Footer />
    </div>
  );
};

export default QrPaymentPage;
