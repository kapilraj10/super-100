"use client";
import React, { FC, useEffect, useState } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import { AiOutlineEye, AiOutlineEyeInvisible } from "react-icons/ai";
import { useRegisterMutation } from "@/redux/features/auth/authApi";
import {  toast } from "react-hot-toast";

type Props = {
  setRoute: (route: string) => void;
};

const schema = Yup.object().shape({
  name: Yup.string().required("Enter your full name."),
  email: Yup.string().email("Enter a valid email address.").required("Enter your email address."),
  phone: Yup.string()
    .required("Enter your mobile number.")
    .test("np-mobile", "Enter a valid 10-digit mobile number (98XXXXXXXX).", (v) =>
      /^9\d{9}$/.test(normalizePhone(v)),
    ),
  password: Yup.string().required("Enter your password.").min(6, "Password must be at least 6 characters."),
});

// strips spaces/dashes and a +977 / 977 / 0 prefix — the backend does the same
const normalizePhone = (v = "") => {
  let d = v.replace(/[\s\-()]/g, "").replace(/^\+/, "");
  if (/^977\d{10}$/.test(d)) d = d.slice(3);
  else if (/^0\d{10}$/.test(d)) d = d.slice(1);
  return d;
};

const SignUp: FC<Props> = ({ setRoute }) => {
  const [show, setShow] = useState(false);
  const [register, { data, error, isLoading, isSuccess }] = useRegisterMutation();

  useEffect(() => {
    if (isSuccess) {
      toast.success(data?.message || "Account created. Check your email for a verification code.");
      setRoute("Verification");
    }
    if (error && "data" in error) {
      toast.error((error as any).data?.message || "Couldn't create your account. Please try again.");
    }
  }, [isSuccess, error]);

  const formik = useFormik({
    initialValues: { name: "", email: "", phone: "", password: "" },
    validationSchema: schema,
    onSubmit: async ({ name, email, phone, password }) => {
      await register({ name, email, phone: normalizePhone(phone), password });
    },
  });

  const { errors, touched, values, handleChange, handleSubmit } = formik;

  return (
    <div className="w-full">
      <div className="text-center mb-6">
        <h2 className="text-2xl font-bold text-navy dark:text-white font-Poppins">
          Create your account
        </h2>
        <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mt-1">
          Start your CEE preparation today
        </p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 font-Poppins mb-1.5">
            Full name
          </label>
          <input
            type="text"
            name="name"
            autoComplete="name"
            value={values.name}
            onChange={handleChange}
            placeholder="Your full name"
            className={`w-full h-11 px-4 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border rounded-xl outline-none transition-all ${errors.name && touched.name
                ? "border-red-500 focus:ring-2 focus:ring-red-500/10"
                : "border-surface-200 dark:border-surface-700 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
              } text-navy dark:text-white placeholder:text-surface-400`}
          />
          {errors.name && touched.name && (
            <p className="mt-1 text-xs text-red-500 font-Poppins">{errors.name}</p>
          )}
        </div>
        <div>
          <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 font-Poppins mb-1.5">
            Email
          </label>
          <input
            type="email"
            name="email"
            autoComplete="email"
            value={values.email}
            onChange={handleChange}
            placeholder="you@example.com"
            className={`w-full h-11 px-4 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border rounded-xl outline-none transition-all ${errors.email && touched.email
                ? "border-red-500 focus:ring-2 focus:ring-red-500/10"
                : "border-surface-200 dark:border-surface-700 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
              } text-navy dark:text-white placeholder:text-surface-400`}
          />
          {errors.email && touched.email && (
            <p className="mt-1 text-xs text-red-500 font-Poppins">{errors.email}</p>
          )}
        </div>
        <div>
          <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 font-Poppins mb-1.5">
            Mobile number
          </label>
          <input
            type="tel"
            name="phone"
            inputMode="tel"
            autoComplete="tel"
            value={values.phone}
            onChange={handleChange}
            placeholder="98XXXXXXXX"
            className={`w-full h-11 px-4 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border rounded-xl outline-none transition-all ${errors.phone && touched.phone
                ? "border-red-500 focus:ring-2 focus:ring-red-500/10"
                : "border-surface-200 dark:border-surface-700 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
              } text-navy dark:text-white placeholder:text-surface-400`}
          />
          {errors.phone && touched.phone && (
            <p className="mt-1 text-xs text-red-500 font-Poppins">{errors.phone}</p>
          )}
        </div>
        <div>
          <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 font-Poppins mb-1.5">
            Password
          </label>
          <div className="relative">
            <input
              type={show ? "text" : "password"}
              name="password"
              autoComplete="new-password"
              value={values.password}
              onChange={handleChange}
              placeholder="At least 6 characters"
              className={`w-full h-11 px-4 pr-10 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border rounded-xl outline-none transition-all ${errors.password && touched.password
                  ? "border-red-500 focus:ring-2 focus:ring-red-500/10"
                  : "border-surface-200 dark:border-surface-700 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
                } text-navy dark:text-white placeholder:text-surface-400`}
            />
            <button
              type="button"
              onClick={() => setShow(!show)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-surface-400 hover:text-surface-600 dark:hover:text-surface-300"
            >
              {show ? <AiOutlineEye size={18} /> : <AiOutlineEyeInvisible size={18} />}
            </button>
          </div>
          {errors.password && touched.password && (
            <p className="mt-1 text-xs text-red-500 font-Poppins">{errors.password}</p>
          )}
        </div>
        <button
          disabled={isLoading}
          type="submit"
          className="w-full h-11 rounded-xl bg-brand-600 text-white text-sm font-semibold font-Poppins hover:bg-brand-700 transition-all active:scale-[0.98] disabled:opacity-70 disabled:cursor-not-allowed flex items-center justify-center"
        >
          {isLoading ? (
            <>
              <span className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <span className="ml-2">Creating account…</span>
            </>
          ) : (
            "Create Account"
          )}
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-surface-500 font-Poppins">
        Already have an account?{" "}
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

export default SignUp;
