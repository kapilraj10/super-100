import TextField from "@components/auth/TextField";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import { useAuth } from "@hooks/useAuth";
import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Link, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MIN_PASSWORD_LENGTH = 6; // matches backend user schema
const OTP_LENGTH = 4; // backend activation code is 4 digits

type Step = "form" | "otp";

interface FormErrors {
  name?: string;
  email?: string;
  password?: string;
  confirmPassword?: string;
  otp?: string;
}

export default function RegisterScreen() {
  const { beginSignUp, confirmSignUp } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [step, setStep] = useState<Step>("form");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [activationToken, setActivationToken] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const clearError = (key: keyof FormErrors) => {
    if (errors[key]) setErrors((prev) => ({ ...prev, [key]: undefined }));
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
      const result = await beginSignUp(
        name.trim(),
        email.trim().toLowerCase(),
        password,
      );
      setActivationToken(result.activationToken);
      setNotice(result.message);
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

  const handleSubmitOtp = async () => {
    setFormError(null);
    if (!otp.trim()) {
      setErrors((prev) => ({ ...prev, otp: "Verification code is required" }));
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    try {
      await confirmSignUp(activationToken, otp);
      // Account activated — send the student to login.
      router.replace("/login");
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

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 24, paddingBottom: insets.bottom + 32 },
        ]}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        <View style={styles.header}>
          <View style={styles.logoWrap}>
            <LinearGradient
              colors={[...Colors.gradient]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.logo}
            >
              <Text allowFontScaling={false} style={styles.logoEmoji}>
                🎓
              </Text>
            </LinearGradient>
          </View>
          <Text style={styles.title}>
            {step === "form" ? "Create Account" : "Verify Your Email"}
          </Text>
          <Text style={styles.subtitle}>
            {step === "form"
              ? "Start your journey to MBBS today"
              : `Enter the ${OTP_LENGTH}-digit code sent to ${email.trim().toLowerCase()}`}
          </Text>
        </View>

        <View style={styles.form}>
          {formError ? (
            <View style={styles.errorBanner}>
              <Text style={styles.bannerText}>{formError}</Text>
            </View>
          ) : null}
          {notice && step === "otp" ? (
            <View style={styles.noticeBanner}>
              <Text style={styles.bannerText}>{notice}</Text>
            </View>
          ) : null}

          {step === "form" ? (
            <>
              <TextField
                label="Full Name"
                placeholder="Enter your full name"
                autoCapitalize="words"
                autoComplete="name"
                value={name}
                onChangeText={(value) => {
                  setName(value);
                  clearError("name");
                }}
                error={errors.name}
              />

              <TextField
                label="Email"
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                value={email}
                onChangeText={(value) => {
                  setEmail(value);
                  clearError("email");
                }}
                error={errors.email}
              />

              <TextField
                label="Password"
                placeholder={`At least ${MIN_PASSWORD_LENGTH} characters`}
                secureTextEntry
                autoCapitalize="none"
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  clearError("password");
                }}
                error={errors.password}
              />

              <TextField
                label="Confirm Password"
                placeholder="Re-enter your password"
                secureTextEntry
                autoCapitalize="none"
                value={confirmPassword}
                onChangeText={(value) => {
                  setConfirmPassword(value);
                  clearError("confirmPassword");
                }}
                error={errors.confirmPassword}
              />
            </>
          ) : (
            <TextField
              label={`Verification Code (${OTP_LENGTH} digits)`}
              placeholder={`${"•".repeat(OTP_LENGTH)}`}
              keyboardType="number-pad"
              maxLength={OTP_LENGTH}
              autoCapitalize="none"
              value={otp}
              onChangeText={(value) => {
                setOtp(value.replace(/[^0-9]/g, ""));
                if (errors.otp)
                  setErrors((prev) => ({ ...prev, otp: undefined }));
              }}
              error={errors.otp}
            />
          )}

          <PrimaryButton
            label={
              step === "form" ? "Create Account" : "Verify & Create Account"
            }
            onPress={() =>
              void (step === "form" ? handleSubmitForm() : handleSubmitOtp())
            }
            loading={submitting}
          />
        </View>

        {step === "form" ? (
          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account?</Text>
            <Link href="/login" asChild>
              <Pressable hitSlop={8}>
                <Text style={styles.footerLink}>Login</Text>
              </Pressable>
            </Link>
          </View>
        ) : (
          <View style={styles.footer}>
            <Link href="/login" asChild>
              <Pressable hitSlop={8}>
                <Text style={styles.footerLink}>Back to Login</Text>
              </Pressable>
            </Link>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: 24,
    justifyContent: "center",
    gap: 30,
  },
  header: {
    alignItems: "center",
    gap: 10,
  },
  logoWrap: {
    marginBottom: 4,
  },
  logo: {
    width: 76,
    height: 76,
    borderRadius: 24,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  logoEmoji: {
    fontSize: 36,
  },
  title: {
    fontFamily: "Raleway_700Bold",
    fontSize: 28,
    color: Colors.textPrimary,
  },
  subtitle: {
    fontFamily: "Nunito_400Regular",
    fontSize: 15,
    color: Colors.textMuted,
    textAlign: "center",
  },
  form: {
    gap: 16,
  },
  errorBanner: {
    backgroundColor: "#FDECEC",
    borderColor: "#F5B7B9",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  noticeBanner: {
    backgroundColor: "#EAF4FF",
    borderColor: "#BFDDFB",
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  bannerText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  footerText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 14.5,
    color: Colors.textMuted,
  },
  footerLink: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14.5,
    color: Colors.primaryDark,
  },
});
