"use client";
import React, { FC, useEffect, useState } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import { AiOutlineEye, AiOutlineEyeInvisible } from "react-icons/ai";
import { useLoginMutation } from "@/redux/features/auth/authApi";
import { toast } from "react-hot-toast";

type Props = {
  setRoute: (route: string) => void;
  setOpen: (open: boolean) => void;
  refetch: any;
};

const schema = Yup.object().shape({
  email: Yup.string().email("Enter a valid email address.").required("Enter your email address."),
  password: Yup.string().required("Enter your password.").min(6, "Password must be at least 6 characters."),
});

const Login: FC<Props> = ({ setRoute, setOpen, refetch }) => {
  const [show, setShow] = useState(false);
  const [login, { isSuccess, error }] = useLoginMutation();

  const formik = useFormik({
    initialValues: { email: "", password: "" },
    validationSchema: schema,
    onSubmit: async ({ email, password }) => {
      await login({ email, password });
    },
  });

  useEffect(() => {
    if (isSuccess) {
      toast.success("Welcome back!");
      setOpen(false);
      refetch();
    }
    if (error && "data" in error) {
      toast.error((error as any).data?.message || "Sign-in failed. Please try again.");
    }
  }, [isSuccess, error]);

  const { errors, touched, values, handleChange, handleSubmit } = formik;

  return (
    <div className="w-full">
      <div className="text-center mb-6">
        <h2 className="text-2xl font-bold text-navy dark:text-white font-Poppins">
          Welcome back
        </h2>
        <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mt-1">
          Sign in to continue your preparation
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
        <div>
          <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 font-Poppins mb-1.5">
            Password
          </label>
          <div className="relative">
            <input
              type={show ? "text" : "password"}
              name="password"
              autoComplete="current-password"
              value={values.password}
              onChange={handleChange}
              placeholder="Enter your password"
              className={`w-full h-11 px-4 pr-10 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border rounded-xl outline-none transition-all ${
                errors.password && touched.password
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
          <div className="mt-1.5 text-right">
            <button
              type="button"
              onClick={() => setRoute("Forgot-Password")}
              className="text-xs font-medium text-brand-600 hover:text-brand-700 font-Poppins"
            >
              Forgot password?
            </button>
          </div>
        </div>
        <button
          type="submit"
          className="w-full h-11 rounded-xl bg-brand-600 text-white text-sm font-semibold font-Poppins hover:bg-brand-700 transition-all active:scale-[0.98] disabled:opacity-50"
        >
          Sign In
        </button>
      </form>
      <p className="mt-6 text-center text-sm text-surface-500 font-Poppins">
        Don&apos;t have an account?{" "}
        <button
          onClick={() => setRoute("Sign-Up")}
          className="text-brand-600 hover:text-brand-700 font-semibold"
        >
          Sign up
        </button>
      </p>
    </div>
  );
};

export default Login;
