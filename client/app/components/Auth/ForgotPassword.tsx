"use client";
import React, { FC, useState } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import { toast } from "react-hot-toast";
import { FiMail } from "react-icons/fi";
import { useForgotPasswordMutation } from "@/redux/features/auth/authApi";

type Props = {
  setRoute: (route: string) => void;
  setOpen: (open: boolean) => void;
};

const schema = Yup.object().shape({
  email: Yup.string().email("Enter a valid email address.").required("Enter your email address."),
});

const ForgotPassword: FC<Props> = ({ setRoute }) => {
  const [sentTo, setSentTo] = useState("");
  const [forgotPassword, { isLoading }] = useForgotPasswordMutation();

  const formik = useFormik({
    initialValues: { email: "" },
    validationSchema: schema,
    onSubmit: async ({ email }) => {
      try {
        await forgotPassword({ email }).unwrap();
        setSentTo(email);
      } catch (error: any) {
        toast.error(error?.data?.message || "Couldn't send the reset link. Please try again.");
      }
    },
  });

  const { errors, touched, values, handleChange, handleSubmit } = formik;

  if (sentTo) {
    return (
      <div className="w-full text-center">
        <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-brand-50 dark:bg-brand-500/10 flex items-center justify-center">
          <FiMail className="text-brand-600" size={22} />
        </div>
        <h2 className="text-2xl font-bold text-navy dark:text-white font-Poppins">
          Check your email
        </h2>
        <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mt-2">
          If an account exists for <span className="font-medium">{sentTo}</span>, we&apos;ve sent a
          link to reset your password. The link expires in 15 minutes.
        </p>
        <button
          onClick={() => setRoute("Login")}
          className="mt-6 w-full h-11 rounded-xl bg-brand-600 text-white text-sm font-semibold font-Poppins hover:bg-brand-700 transition-all"
        >
          Back to sign in
        </button>
        <button
          onClick={() => setSentTo("")}
          className="mt-3 text-sm text-brand-600 hover:text-brand-700 font-medium font-Poppins"
        >
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <div className="w-full">
      <div className="text-center mb-6">
        <h2 className="text-2xl font-bold text-navy dark:text-white font-Poppins">
          Forgot password?
        </h2>
        <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mt-1">
          Enter your email and we&apos;ll send you a link to reset your password.
        </p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 font-Poppins mb-1.5">
            Email
          </label>
          <input
            type="email"
            name="email"
            autoComplete="username"
            value={values.email}
            onChange={handleChange}
            placeholder="you@example.com"
            className={`w-full h-11 px-4 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border rounded-xl outline-none transition-all ${
              errors.email && touched.email
                ? "border-red-500 focus:ring-2 focus:ring-red-500/10"
                : "border-surface-200 dark:border-surface-700 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
            } text-navy dark:text-white placeholder:text-surface-400`}
          />
          {errors.email && touched.email && (
            <p className="mt-1 text-xs text-red-500 font-Poppins">{errors.email}</p>
          )}
        </div>
        <button
          type="submit"
          disabled={isLoading}
          className="w-full h-11 rounded-xl bg-brand-600 text-white text-sm font-semibold font-Poppins hover:bg-brand-700 transition-all active:scale-[0.98] disabled:opacity-50"
        >
          {isLoading ? "Sending…" : "Send Reset Link"}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-surface-500 font-Poppins">
        Remembered it?{" "}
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

export default ForgotPassword;
