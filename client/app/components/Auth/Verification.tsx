import {
  useActivationMutation,
  useResendActivationOtpMutation,
} from "@/redux/features/auth/authApi";
import React, { FC, useEffect, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { useSelector } from "react-redux";

type Props = {
  setRoute: (route: string) => void;
};

type VerifyNumber = {
  "0": string;
  "1": string;
  "2": string;
  "3": string;
};

const Verification: FC<Props> = ({ setRoute }) => {
  const { token } = useSelector((state: any) => state.auth);
  const [activation, { isSuccess, error }] = useActivationMutation();
  const [resendActivationOtp, { isLoading: isResending }] =
    useResendActivationOtpMutation();
  const [invalidError, setInvalidError] = useState<boolean>(false);
  const [cooldown, setCooldown] = useState(60);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((seconds) => Math.max(0, seconds - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (isSuccess) {
      toast.success("Your account is verified. You can now sign in.");
      setRoute("Login");
    }
    if (error && "data" in error) {
      toast.error((error as any).data?.message || "Verification failed. Check the code and try again.");
      setInvalidError(true);
    }
  }, [isSuccess, error]);

  const inputRefs = [
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
    useRef<HTMLInputElement>(null),
  ];

  const [verifyNumber, setVerifyNumber] = useState<VerifyNumber>({
    0: "",
    1: "",
    2: "",
    3: "",
  });

  const verificationHandler = async () => {
    const verificationNumber = Object.values(verifyNumber).join("");
    if (verificationNumber.length !== 4) {
      setInvalidError(true);
      return;
    }
    await activation({
      activation_token: token,
      activation_code: verificationNumber,
    });
  };

  const resendHandler = async () => {
    if (!token || cooldown > 0 || isResending) return;

    try {
      const result = await resendActivationOtp({
        activation_token: token,
      }).unwrap();
      setCooldown(60);
      setVerifyNumber({ 0: "", 1: "", 2: "", 3: "" });
      setInvalidError(false);
      toast.success(result.message || "A new verification code was sent.");
    } catch (resendError: any) {
      toast.error(
        resendError?.data?.message ||
          "Unable to resend the verification code. Please try again.",
      );
    }
  };

  const handleInputChange = (index: number, value: string) => {
    setInvalidError(false);
    const newVerifyNumber = { ...verifyNumber, [index]: value };
    setVerifyNumber(newVerifyNumber);
    if (value === "" && index > 0) {
      inputRefs[index - 1].current?.focus();
    } else if (value.length === 1 && index < 3) {
      inputRefs[index + 1].current?.focus();
    }
  };

  return (
    <div className="w-full">
      <div className="text-center mb-6">
        <div className="w-16 h-16 rounded-2xl bg-brand-50 dark:bg-brand-950/50 flex items-center justify-center text-brand-600 mx-auto mb-4">
          <svg className="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
          </svg>
        </div>
        <h2 className="text-2xl font-bold text-navy dark:text-white font-Poppins">
          Verify your email
        </h2>
        <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mt-1">
          Enter the 4-digit code sent to your email
        </p>
      </div>
      <div className="flex items-center justify-center gap-3 mb-6">
        {Object.keys(verifyNumber).map((key, index) => (
          <input
            type="number"
            key={key}
            ref={inputRefs[index]}
            className={`w-14 h-14 text-center text-xl font-bold font-Poppins bg-surface-50 dark:bg-surface-800/50 border-2 rounded-xl outline-none transition-all ${
              invalidError
                ? "animate-pulse border-red-500 text-red-500"
                : "border-surface-200 dark:border-surface-700 text-navy dark:text-white focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
            }`}
            maxLength={1}
            value={verifyNumber[key as keyof VerifyNumber]}
            onChange={(e) => handleInputChange(index, e.target.value)}
          />
        ))}
      </div>
      <button
        onClick={verificationHandler}
        className="w-full h-11 rounded-xl bg-brand-600 text-white text-sm font-semibold font-Poppins hover:bg-brand-700 transition-all active:scale-[0.98]"
      >
        Verify Code
      </button>
      <div className="mt-4 text-center text-sm font-Poppins text-surface-500 dark:text-surface-400">
        Didn&apos;t receive the code?{" "}
        <button
          type="button"
          onClick={resendHandler}
          disabled={cooldown > 0 || isResending}
          className="font-semibold text-brand-600 hover:text-brand-700 disabled:cursor-not-allowed disabled:text-surface-400"
        >
          {isResending
            ? "Sending…"
            : cooldown > 0
              ? `Resend in ${cooldown}s`
              : "Resend code"}
        </button>
      </div>
      <p className="mt-6 text-center text-sm text-surface-500 font-Poppins">
        Go back to{" "}
        <button
          onClick={() => setRoute("Login")}
          className="text-brand-600 hover:text-brand-700 font-semibold"
        >
          Sign in
        </button>
      </p>
    </div>
  );
};

export default Verification;
