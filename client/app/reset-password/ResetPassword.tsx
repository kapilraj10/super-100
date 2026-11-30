"use client";
import React, { FC, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useFormik } from "formik";
import * as Yup from "yup";
import { toast } from "react-hot-toast";
import { AiOutlineEye, AiOutlineEyeInvisible } from "react-icons/ai";
import { FiCheckCircle, FiAlertCircle } from "react-icons/fi";
import { useResetPasswordMutation } from "@/redux/features/auth/authApi";

type Props = {
  onLogin: () => void;
  onRequestNew: () => void;
};

const schema = Yup.object().shape({
  password: Yup.string()
    .min(6, "Password must be at least 6 characters.")
    .required("Enter a new password."),
  confirmPassword: Yup.string()
    .oneOf([Yup.ref("password")], "Passwords don't match.")
    .required("Confirm your new password."),
});

const inputClass = (hasError: boolean) =>
  `w-full h-11 px-4 pr-10 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border rounded-xl outline-none transition-all ${
    hasError
      ? "border-red-500 focus:ring-2 focus:ring-red-500/10"
      : "border-surface-200 dark:border-surface-700 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
  } text-navy dark:text-white placeholder:text-surface-400`;

const ResetPassword: FC<Props> = ({ onLogin, onRequestNew }) => {
  const token = useSearchParams()?.get("token") || "";
  const [show, setShow] = useState(false);
  const [done, setDone] = useState(false);
  const [resetPassword, { isLoading }] = useResetPasswordMutation();

  const formik = useFormik({
    initialValues: { password: "", confirmPassword: "" },
    validationSchema: schema,
    onSubmit: async ({ password }) => {
      try {
        await resetPassword({ token, password }).unwrap();
        setDone(true);
      } catch (error: any) {
        toast.error(error?.data?.message || "Couldn't reset your password. Please try again.");
      }
    },
  });

  const { errors, touched, values, handleChange, handleSubmit } = formik;

  let content: React.ReactNode;
  if (!token) {
    content = (
      <div className="text-center">
        <FiAlertCircle className="mx-auto mb-4 text-red-500" size={40} />
        <h1 className="text-2xl font-bold text-navy dark:text-white font-Poppins">
          Invalid reset link
        </h1>
        <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mt-2">
          This reset link is incomplete or has expired. Request a new one to continue.
        </p>
        <button
          onClick={onRequestNew}
          className="mt-6 w-full h-11 rounded-xl bg-brand-600 text-white text-sm font-semibold font-Poppins hover:bg-brand-700 transition-all"
        >
          Request New Link
        </button>
      </div>
    );
  } else if (done) {
    content = (
      <div className="text-center">
        <FiCheckCircle className="mx-auto mb-4 text-green-500" size={40} />
        <h1 className="text-2xl font-bold text-navy dark:text-white font-Poppins">
          Password updated
        </h1>
        <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mt-2">
          Your password has been reset and you&apos;ve been signed out of all devices.
          Sign in with your new password.
        </p>
        <button
          onClick={onLogin}
          className="mt-6 w-full h-11 rounded-xl bg-brand-600 text-white text-sm font-semibold font-Poppins hover:bg-brand-700 transition-all"
        >
          Sign In
        </button>
      </div>
    );
  } else {
    content = (
      <>
        <div className="text-center mb-6">
          <h1 className="text-2xl font-bold text-navy dark:text-white font-Poppins">
            Set a new password
          </h1>
          <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mt-1">
            Choose a strong password you haven&apos;t used before.
          </p>
        </div>
        <form onSubmit={handleSubmit} className="space-y-4">
          {(["password", "confirmPassword"] as const).map((name) => (
            <div key={name}>
              <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 font-Poppins mb-1.5">
                {name === "password" ? "New password" : "Confirm password"}
              </label>
              <div className="relative">
                <input
                  type={show ? "text" : "password"}
                  name={name}
                  autoComplete="new-password"
                  value={values[name]}
                  onChange={handleChange}
                  placeholder={name === "password" ? "At least 6 characters" : "Re-enter your password"}
                  className={inputClass(!!(errors[name] && touched[name]))}
                />
                {name === "password" && (
                  <button
                    type="button"
                    onClick={() => setShow(!show)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-surface-400 hover:text-surface-600 dark:hover:text-surface-300"
                  >
                    {show ? <AiOutlineEye size={18} /> : <AiOutlineEyeInvisible size={18} />}
                  </button>
                )}
              </div>
              {errors[name] && touched[name] && (
                <p className="mt-1 text-xs text-red-500 font-Poppins">{errors[name]}</p>
              )}
            </div>
          ))}
          <button
            type="submit"
            disabled={isLoading}
            className="w-full h-11 rounded-xl bg-brand-600 text-white text-sm font-semibold font-Poppins hover:bg-brand-700 transition-all active:scale-[0.98] disabled:opacity-50"
          >
            {isLoading ? "Saving…" : "Reset Password"}
          </button>
        </form>
      </>
    );
  }

  return (
    <div className="container-main py-16 min-h-[60vh] flex items-center justify-center">
      <div className="w-full max-w-md bg-white dark:bg-surface-900 border border-surface-100 dark:border-surface-800 rounded-2xl p-6 sm:p-8 shadow-soft-sm">
        {content}
      </div>
    </div>
  );
};

export default ResetPassword;
