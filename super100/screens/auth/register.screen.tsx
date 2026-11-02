import AuthShell, { FormBanner } from "@components/auth/auth.shell";
import OtpInput from "@components/auth/otp.input";
import TextField from "@components/auth/TextField";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@hooks/useAuth";
import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance } from "react-native";
import { Link, useRouter } from "expo-router";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// strips spaces/dashes and a +977 / 977 / 0 prefix — the backend does the same
function normalizePhone(value: string): string {
  let d = value.replace(/[\s\-()]/g, "").replace(/^\+/, "");
  if (/^977\d{10}$/.test(d)) d = d.slice(3);
  else if (/^0\d{10}$/.test(d)) d = d.slice(1);
  return d;
}
const PHONE_REGEX = /^9\d{9}$/; // Nepali mobile: 98XXXXXXXX
const MIN_PASSWORD_LENGTH = 6; // matches backend user schema
const OTP_LENGTH = 4; // backend activation code is 4 digits
const RESEND_COOLDOWN_SECONDS = 60;

type Step = "form" | "otp";

interface FormErrors {
  name?: string;
  email?: string;
  phone?: string;
  password?: string;
  confirmPassword?: string;
  otp?: string;
}

// 0..4 — length, mixed case, digits, symbols
function passwordScore(password: string): number {
  if (!password) return 0;
  let score = password.length >= MIN_PASSWORD_LENGTH ? 1 : 0;
  if (password.length >= 10) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;
  else if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 0.5;
  return Math.min(4, Math.floor(score));
}

const STRENGTH = [
  { label: "Too short", color: Colors.danger },
  { label: "Weak", color: Colors.danger },
  { label: "Fair", color: Colors.warning },
  { label: "Good", color: Colors.primary },
  { label: "Strong", color: Colors.success },
];

function StepIndicator({ step }: { step: Step }) {
  const steps: Array<{ key: Step; label: string }> = [
    { key: "form", label: "Your details" },
    { key: "otp", label: "Verify email" },
  ];
  const activeIndex = steps.findIndex((s) => s.key === step);
  return (
    <View style={styles.steps}>
      {steps.map((s, index) => {
        const done = index < activeIndex;
        const active = index === activeIndex;
        return (
          <React.Fragment key={s.key}>
            {index > 0 ? (
              <View style={[styles.stepLine, index <= activeIndex && styles.stepLineDone]} />
            ) : null}
            <View style={styles.stepItem}>
              <View
                style={[
                  styles.stepDot,
                  (active || done) && styles.stepDotActive,
                ]}
              >
                {done ? (
                  <Ionicons name="checkmark" size={13} color="#FFFFFF" />
                ) : (
                  <Text
                    style={[styles.stepNum, active && styles.stepNumActive]}
                  >
                    {index + 1}
                  </Text>
                )}
              </View>
              <Text style={[styles.stepLabel, active && styles.stepLabelActive]}>
                {s.label}
              </Text>
            </View>
          </React.Fragment>
        );
      })}
    </View>
  );
}

export default function RegisterScreen() {
  const { beginSignUp, confirmSignUp } = useAuth();
  const router = useRouter();
  const emailRef = useRef<TextInputInstance>(null);
  const phoneRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const confirmRef = useRef<TextInputInstance>(null);

  const [step, setStep] = useState<Step>("form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [activationToken, setActivationToken] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [verified, setVerified] = useState(false);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const clearError = (key: keyof FormErrors) => {
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const strength = passwordScore(password);

  const requestCode = async () => {
    const result = await beginSignUp(
      name.trim(),
      email.trim().toLowerCase(),
      normalizePhone(phone),
      password,
    );
    setActivationToken(result.activationToken);
    setNotice(result.message);
    setResendIn(RESEND_COOLDOWN_SECONDS);
  };

  const handleSubmitForm = async () => {
    setFormError(null);
    const nextErrors: FormErrors = {};

    if (!name.trim()) {
      nextErrors.name = "Full name is required";
    }
    if (!email.trim()) {
      nextErrors.email = "Email is required";
    } else if (!EMAIL_REGEX.test(email.trim())) {
      nextErrors.email = "Please enter a valid email address";
    }
    if (!phone.trim()) {
      nextErrors.phone = "Mobile number is required";
    } else if (!PHONE_REGEX.test(normalizePhone(phone))) {
      nextErrors.phone = "Enter a valid 10-digit mobile number (98XXXXXXXX)";
    }
    if (!password) {
      nextErrors.password = "Password is required";
    } else if (password.length < MIN_PASSWORD_LENGTH) {
      nextErrors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters`;
    }
    if (!confirmPassword) {
      nextErrors.confirmPassword = "Please confirm your password";
    } else if (confirmPassword !== password) {
      nextErrors.confirmPassword = "Passwords do not match";
    }

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || submitting) return;

    setSubmitting(true);
    try {
      await requestCode();
      setOtp("");
      setStep("otp");
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to create your account. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (resendIn > 0 || submitting) return;
    setFormError(null);
    setSubmitting(true);
    try {
      await requestCode();
      setOtp("");
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Could not resend the code.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitOtp = async (code = otp) => {
    setFormError(null);
    if (code.length !== OTP_LENGTH) {
      setErrors((prev) => ({
        ...prev,
        otp: `Enter the ${OTP_LENGTH}-digit code from your email`,
      }));
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    try {
      await confirmSignUp(activationToken, code);
      setVerified(true);
      // Account activated — send the student to login.
      setTimeout(() => router.replace("/login"), 1200);
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to verify the code. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const footer =
    step === "form" ? (
      <>
        <Text style={styles.footerText}>Already have an account?</Text>
        <Link href="/login" asChild>
          <Pressable hitSlop={8}>
            <Text style={styles.footerLink}>Login</Text>
          </Pressable>
        </Link>
      </>
    ) : (
      <Pressable
        hitSlop={8}
        onPress={() => {
          setStep("form");
          setFormError(null);
          setNotice(null);
        }}
        style={styles.backRow}
      >
        <Ionicons name="arrow-back" size={15} color={Colors.primaryDark} />
        <Text style={styles.footerLink}>Change email</Text>
      </Pressable>
    );

  return (
    <AuthShell
      title={step === "form" ? "Create your account" : "Verify your email"}
      subtitle={
        step === "form"
          ? "Start your journey to MBBS today — it takes a minute."
          : `We sent a ${OTP_LENGTH}-digit code to ${email.trim().toLowerCase()}`
      }
      top={<StepIndicator step={step} />}
      footer={footer}
    >
      {formError ? <FormBanner tone="error" message={formError} /> : null}
      {verified ? (
        <FormBanner
          tone="success"
          message="Email verified! Taking you to login…"
        />
      ) : notice && step === "otp" ? (
        <FormBanner tone="info" message={notice} />
      ) : null}

      {step === "form" ? (
        <>
          <TextField
            label="Full Name"
            icon="person-outline"
            placeholder="Enter your full name"
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => emailRef.current?.focus()}
            value={name}
            onChangeText={(value) => {
              setName(value);
              clearError("name");
            }}
            error={errors.name}
          />

          <TextField
            ref={emailRef}
            label="Email"
            icon="mail-outline"
            placeholder="you@example.com"
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => phoneRef.current?.focus()}
            value={email}
            onChangeText={(value) => {
              setEmail(value);
              clearError("email");
            }}
            error={errors.email}
          />

          <TextField
            ref={phoneRef}
            label="Mobile Number"
            icon="call-outline"
            placeholder="98XXXXXXXX"
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={16}
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={() => passwordRef.current?.focus()}
            value={phone}
            onChangeText={(value) => {
              setPhone(value);
              clearError("phone");
            }}
            error={errors.phone}
          />

          <View style={styles.passwordGroup}>
            <TextField
              ref={passwordRef}
              label="Password"
              icon="lock-closed-outline"
              placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
              secureTextEntry
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => confirmRef.current?.focus()}
              value={password}
              onChangeText={(value) => {
                setPassword(value);
                clearError("password");
              }}
              error={errors.password}
            />
            {password ? (
              <View style={styles.strengthRow}>
                <View style={styles.strengthBars}>
                  {[1, 2, 3, 4].map((level) => (
                    <View
                      key={level}
                      style={[
                        styles.strengthBar,
                        strength >= level && {
                          backgroundColor: STRENGTH[strength].color,
                        },
                      ]}
                    />
                  ))}
                </View>
                <Text
                  style={[
                    styles.strengthLabel,
                    { color: STRENGTH[strength].color },
                  ]}
                >
                  {STRENGTH[strength].label}
                </Text>
              </View>
            ) : null}
          </View>

          <TextField
            ref={confirmRef}
            label="Confirm Password"
            icon="shield-checkmark-outline"
            placeholder="Re-enter your password"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={() => void handleSubmitForm()}
            value={confirmPassword}
            onChangeText={(value) => {
              setConfirmPassword(value);
              clearError("confirmPassword");
            }}
            error={errors.confirmPassword}
          />
        </>
      ) : (
        <>
          <OtpInput
            length={OTP_LENGTH}
            value={otp}
            onChange={(value) => {
              setOtp(value);
              clearError("otp");
            }}
            onComplete={(value) => void handleSubmitOtp(value)}
            error={errors.otp}
          />
          <View style={styles.resendRow}>
            <Text style={styles.footerText}>Didn’t get the code?</Text>
            <Pressable
              hitSlop={8}
              disabled={resendIn > 0 || submitting}
              onPress={() => void handleResend()}
            >
              <Text
                style={[
                  styles.footerLink,
                  (resendIn > 0 || submitting) && styles.linkDisabled,
                ]}
              >
                {resendIn > 0 ? `Resend in ${resendIn}s` : "Resend code"}
              </Text>
            </Pressable>
          </View>
        </>
      )}

      <PrimaryButton
        label={step === "form" ? "Continue" : "Verify & Create Account"}
        onPress={() =>
          void (step === "form" ? handleSubmitForm() : handleSubmitOtp())
        }
        loading={submitting}
        disabled={verified}
      />

      {step === "form" ? (
        <Text style={styles.terms}>
          By continuing you agree to Super 100’s terms of use and privacy
          policy.
        </Text>
      ) : null}
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  steps: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 12,
  },
  stepItem: {
    alignItems: "center",
    gap: 5,
    width: 92,
  },
  stepDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.dotInactive,
    alignItems: "center",
    justifyContent: "center",
  },
  stepDotActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  stepNum: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12,
    color: Colors.textMuted,
  },
  stepNumActive: {
    color: "#FFFFFF",
  },
  stepLabel: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  stepLabelActive: {
    fontFamily: "Nunito_700Bold",
    color: Colors.primaryDeep,
  },
  stepLine: {
    flex: 1,
    maxWidth: 60,
    height: 2,
    borderRadius: 1,
    backgroundColor: Colors.dotInactive,
    marginBottom: 18,
  },
  stepLineDone: {
    backgroundColor: Colors.primary,
  },
  passwordGroup: {
    gap: 8,
  },
  strengthRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  strengthBars: {
    flex: 1,
    flexDirection: "row",
    gap: 5,
  },
  strengthBar: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.border,
  },
  strengthLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12,
    minWidth: 60,
    textAlign: "right",
  },
  resendRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  backRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  terms: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    lineHeight: 16,
    color: Colors.textMuted,
    textAlign: "center",
  },
  footerText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 14,
    color: Colors.textMuted,
  },
  footerLink: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.primaryDark,
  },
  linkDisabled: {
    color: Colors.textMuted,
  },
});
