"use client";
import React, { FC, useEffect, useState } from "react";
import { useFormik } from "formik";
import * as Yup from "yup";
import {
  AiOutlineEye,
  AiOutlineEyeInvisible,
  AiFillGithub,
} from "react-icons/ai";
import { FcGoogle } from "react-icons/fc";
import { styles } from "../../../app/styles/style";
import {
  useLoginMutation,
  useVerifyLoginMutation,
} from "@/redux/features/auth/authApi";
import { toast } from "react-hot-toast";
import { signIn } from "next-auth/react";

type Props = {
  setRoute: (route: string) => void;
  setOpen: (open: boolean) => void;
  refetch: any;
};

const schema = Yup.object().shape({
  email: Yup.string()
    .email("Invalid email!")
    .required("Please enter your email!"),
  password: Yup.string().required("Please enter your password!").min(6),
});

const otpSchema = Yup.object().shape({
  otp: Yup.string()
    .length(6, "Code must be 6 digits!")
    .required("Please enter the verification code!"),
});

const Login: FC<Props> = ({ setRoute, setOpen, refetch }) => {
  const [show, setShow] = useState(false);
  const [step, setStep] = useState<"credentials" | "otp">("credentials");
  const [loginToken, setLoginToken] = useState<string | null>(null);

  const [login, { isSuccess: loginSuccess, error: loginError }] =
    useLoginMutation();
  const [
    verifyLogin,
    { isSuccess: verifySuccess, error: verifyError, isLoading: verifying },
  ] = useVerifyLoginMutation();

  const formik = useFormik({
    initialValues: { email: "", password: "" },
    validationSchema: schema,
    onSubmit: async ({ email, password }) => {
      try {
        const result = await login({ email, password }).unwrap();
        if (result?.loginToken) setLoginToken(result.loginToken);
      } catch {
        // error surfaced via loginError effect
      }
    },
  });

  const otpFormik = useFormik({
    initialValues: { otp: "" },
    validationSchema: otpSchema,
    onSubmit: async ({ otp }) => {
      if (!loginToken) return;
      await verifyLogin({ loginToken, otp });
    },
  });

  useEffect(() => {
    if (loginSuccess) {
      // the API responds with a loginToken; the code itself is emailed
      toast.success("Verification code sent to your email!");
      setStep("otp");
    }
    if (loginError) {
      if ("data" in loginError) {
        const errorData = loginError as any;
        toast.error(errorData.data?.message || "Login failed");
      }
    }
  }, [loginSuccess, loginError]);

  useEffect(() => {
    if (verifySuccess) {
      toast.success("Login Successfully!");
      setOpen(false);
      refetch();
    }
    if (verifyError) {
      if ("data" in verifyError) {
        const errorData = verifyError as any;
        toast.error(errorData.data?.message || "Invalid code");
      }
    }
  }, [verifySuccess, verifyError]);

  const {
    errors: otpErrors,
    touched: otpTouched,
    values: otpValues,
    handleChange: handleOtpChange,
    handleSubmit: handleOtpSubmit,
  } = otpFormik;

  const { errors, touched, values, handleChange, handleSubmit } = formik;

  return (
    <div className="w-full">
      {step === "credentials" ? (
        <>
          <h1 className={`${styles.title}`}>Login with ELearning</h1>
          <form onSubmit={handleSubmit}>
            <label className={`${styles.label}`} htmlFor="email">
              Enter your Email
            </label>
            <input
              type="email"
              name="email"
              value={values.email}
              onChange={handleChange}
              id="email"
              placeholder="loginmail@gmail.com"
              className={`${errors.email && touched.email && "border-red-500"} ${
                styles.input
              }`}
            />
            {errors.email && touched.email && (
              <span className="text-red-500 pt-2 block">{errors.email}</span>
            )}
            <div className="w-full mt-5 relative mb-1">
              <label className={`${styles.label}`} htmlFor="email">
                Enter your password
              </label>
              <input
                type={!show ? "password" : "text"}
                name="password"
                value={values.password}
                onChange={handleChange}
                id="password"
                placeholder="password!@%"
                className={`${
                  errors.password && touched.password && "border-red-500"
                } ${styles.input}`}
              />
              {!show ? (
                <AiOutlineEyeInvisible
                  className="absolute bottom-3 right-2 z-1 cursor-pointer"
                  size={20}
                  onClick={() => setShow(true)}
                />
              ) : (
                <AiOutlineEye
                  className="absolute bottom-3 right-2 z-1 cursor-pointer"
                  size={20}
                  onClick={() => setShow(false)}
                />
              )}
              {errors.password && touched.password && (
                <span className="text-red-500 pt-2 block">
                  {errors.password}
                </span>
              )}
            </div>
            <div className="w-full mt-5">
              <input
                type="submit"
                value="Login"
                className={`${styles.button}`}
              />
            </div>
          </form>
          <br />
        </>
      ) : (
        <>
          <h1 className={`${styles.title}`}>Enter Verification Code</h1>
          <p className="text-center text-[14px] text-black dark:text-white pb-3">
            We sent a 6-digit code to{" "}
            <span className="font-semibold">{values.email}</span>
          </p>
          <form onSubmit={handleOtpSubmit}>
            <label className={`${styles.label}`} htmlFor="otp">
              Verification Code
            </label>
            <input
              type="text"
              name="otp"
              inputMode="numeric"
              maxLength={6}
              value={otpValues.otp}
              onChange={handleOtpChange}
              id="otp"
              placeholder="••••••"
              className={`${
                otpErrors.otp && otpTouched.otp && "border-red-500"
              } ${styles.input} text-center tracking-[8px] text-[20px]`}
            />
            {otpErrors.otp && otpTouched.otp && (
              <span className="text-red-500 pt-2 block">{otpErrors.otp}</span>
            )}
            <div className="w-full mt-5">
              <input
                type="submit"
                value={verifying ? "Verifying..." : "Verify & Login"}
                disabled={verifying}
                className={`${styles.button}`}
              />
            </div>
            <div className="w-full mt-4 flex justify-between">
              <span
                className="text-[#2190ff] text-[14px] cursor-pointer"
                onClick={() => setStep("credentials")}
              >
                ← Back
              </span>
              <span
                className="text-[#2190ff] text-[14px] cursor-pointer"
                onClick={async () => {
                  await login({ email: values.email, password: values.password });
                }}
              >
                Resend code
              </span>
            </div>
          </form>
          <br />
        </>
      )}
      {step === "credentials" && (
        <>
          <h5 className="text-center pt-0 font-Poppins text-[14px] text-black dark:text-white">
            Or join with
          </h5>
          <div className="flex items-center justify-center my-3">
            <FcGoogle
              size={30}
              className="cursor-pointer mr-2"
              onClick={() => signIn("google")}
            />
            <AiFillGithub
              size={30}
              className="cursor-pointer ml-2"
              onClick={() => signIn("github")}
            />
          </div>
          <h5 className="text-center pt-4 font-Poppins text-[14px]">
            Not have any account?{" "}
            <span
              className="text-[#2190ff] pl-1 cursor-pointer"
              onClick={() => setRoute("Sign-Up")}
            >
              Sign up
            </span>
          </h5>
        </>
      )}
      <br />
    </div>
  );
};

export default Login;
