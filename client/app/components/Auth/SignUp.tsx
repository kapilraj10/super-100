"use client";
import React, { FC, useEffect, useState } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import { AiOutlineEye, AiOutlineEyeInvisible } from "react-icons/ai";
import { FcGoogle } from "react-icons/fc";
import { useRegisterMutation } from "@/redux/features/auth/authApi";
import {  toast } from "react-hot-toast";
import { signIn } from "next-auth/react";

type Props = {
  setRoute: (route: string) => void;
};

const schema = Yup.object().shape({
  name: Yup.string().required("Please enter your name!"),
  email: Yup.string().email("Invalid email!").required("Please enter your email!"),
  password: Yup.string().required("Please enter your password!").min(6),
});

const SignUp: FC<Props> = ({ setRoute }) => {
  const [show, setShow] = useState(false);
  const [register, { data, error, isLoading, isSuccess }] = useRegisterMutation();

  useEffect(() => {
    if (isSuccess) {
      toast.success(data?.message || "Registration successful! Please check your email.");
      setRoute("Verification");
    }
    if (error && "data" in error) {
      toast.error((error as any).data?.message || "Registration failed");
    }
  }, [isSuccess, error]);

  const formik = useFormik({
    initialValues: { name: "", email: "", password: "" },
    validationSchema: schema,
    onSubmit: async ({ name, email, password }) => {
      await register({ name, email, password });
    },
  });

  const { errors, touched, values, handleChange, handleSubmit } = formik;

  return (
    <div className="w-full">
      <div className="text-center mb-6">
        <h2 className="text-2xl font-bold text-surface-900 dark:text-white font-Poppins">
          Create your account
        </h2>
        <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mt-1">
          Start your medical entrance preparation today
        </p>
      </div>
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-medium text-surface-700 dark:text-surface-300 font-Poppins mb-1.5">
            Full Name
          </label>
          <input
            type="text"
            name="name"
            value={values.name}
            onChange={handleChange}
            placeholder="John Doe"
            className={`w-full h-11 px-4 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border rounded-xl outline-none transition-all ${errors.name && touched.name
                ? "border-red-500 focus:ring-2 focus:ring-red-500/10"
                : "border-surface-200 dark:border-surface-700 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
              } text-surface-900 dark:text-white placeholder:text-surface-400`}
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
            value={values.email}
            onChange={handleChange}
            placeholder="you@example.com"
            className={`w-full h-11 px-4 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border rounded-xl outline-none transition-all ${errors.email && touched.email
                ? "border-red-500 focus:ring-2 focus:ring-red-500/10"
                : "border-surface-200 dark:border-surface-700 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
              } text-surface-900 dark:text-white placeholder:text-surface-400`}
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
              value={values.password}
              onChange={handleChange}
              placeholder="Min 6 characters"
              className={`w-full h-11 px-4 pr-10 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border rounded-xl outline-none transition-all ${errors.password && touched.password
                  ? "border-red-500 focus:ring-2 focus:ring-red-500/10"
                  : "border-surface-200 dark:border-surface-700 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
                } text-surface-900 dark:text-white placeholder:text-surface-400`}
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
              <span className="ml-2">Creating account...</span>
            </>
          ) : (
            "Create Account"
          )}
        </button>
      </form>
      <div className="mt-5">
        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-surface-200 dark:border-surface-700" />
          </div>
          <div className="relative flex justify-center text-xs">
            <span className="px-2 bg-white dark:bg-surface-900 text-surface-400 font-Poppins">
              Or continue with
            </span>
          </div>
        </div>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            disabled={isLoading}
            onClick={() => signIn("google")}
            className="flex-1 h-10 flex items-center justify-center gap-2 border border-surface-200 dark:border-surface-700 rounded-xl hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors"
          >
            <FcGoogle size={18} />
            <span className="text-sm font-medium text-surface-600 dark:text-surface-400 font-Poppins">Google</span>
          </button>
          <button
            type="button"
            onClick={() => signIn("github")}
            className="flex-1 h-10 flex items-center justify-center gap-2 border border-surface-200 dark:border-surface-700 rounded-xl hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors"
          >
            <svg className="w-[18px] h-[18px] text-surface-600 dark:text-surface-400" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
            </svg>
            <span className="text-sm font-medium text-surface-600 dark:text-surface-400 font-Poppins">GitHub</span>
          </button>
        </div>
      </div>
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
