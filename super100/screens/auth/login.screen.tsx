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
const OTP_LENGTH = 6;

type Step = "credentials" | "otp";

interface FormErrors {
  email?: string;
  password?: string;
  otp?: string;
}

export default function LoginScreen() {
  const { beginSignIn, confirmSignIn } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [step, setStep] = useState<Step>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [loginToken, setLoginToken] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmitCredentials = async () => {
    setFormError(null);
    const nextErrors: FormErrors = {};
    if (!email.trim()) {
      nextErrors.email = "Email is required";
    } else if (!EMAIL_REGEX.test(email.trim())) {
      nextErrors.email = "Please enter a valid email address";
    }
    if (!password) {
      nextErrors.password = "Password is required";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || submitting) return;

    setSubmitting(true);
    try {
      const result = await beginSignIn(email.trim().toLowerCase(), password);
      setLoginToken(result.loginToken);
      setNotice(result.message);
      setStep("otp");
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to login. Please try again.",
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
      await confirmSignIn(loginToken, otp);
      router.replace("/(tabs)");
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

  const handleBackToCredentials = () => {
    setStep("credentials");
    setOtp("");
    setLoginToken("");
    setNotice(null);
    setFormError(null);
    setErrors({});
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
                🩺
              </Text>
            </LinearGradient>
          </View>
          <Text style={styles.title}>
            {step === "credentials" ? "Welcome Back" : "Verify It's You"}
          </Text>
          <Text style={styles.subtitle}>
            {step === "credentials"
              ? "Login to continue your preparation"
              : `Enter the ${OTP_LENGTH}-digit code sent to your email`}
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

          {step === "credentials" ? (
            <>
              <TextField
                label="Email"
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoComplete="email"
                value={email}
                onChangeText={(value) => {
                  setEmail(value);
                  if (errors.email)
                    setErrors((prev) => ({ ...prev, email: undefined }));
                }}
                error={errors.email}
              />

              <TextField
                label="Password"
                placeholder="Enter your password"
                secureTextEntry
                autoCapitalize="none"
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  if (errors.password)
                    setErrors((prev) => ({ ...prev, password: undefined }));
                }}
                error={errors.password}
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
            label={step === "credentials" ? "Continue" : "Verify & Login"}
            onPress={() =>
              void (step === "credentials"
                ? handleSubmitCredentials()
                : handleSubmitOtp())
            }
            loading={submitting}
          />

          {step === "otp" ? (
            <Pressable onPress={handleBackToCredentials} hitSlop={10}>
              <Text style={styles.secondaryAction}>
                Wrong email? Go back and login again
              </Text>
            </Pressable>
          ) : null}
        </View>

        {step === "credentials" ? (
          <View style={styles.footer}>
            <Text style={styles.footerText}>Don't have an account?</Text>
            <Link href="/register" asChild>
              <Pressable hitSlop={8}>
                <Text style={styles.footerLink}>Register</Text>
              </Pressable>
            </Link>
          </View>
        ) : null}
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
    gap: 34,
  },
  header: {
    alignItems: "center",
    gap: 10,
  },
  logoWrap: {
    marginBottom: 6,
  },
  logo: {
    width: 84,
    height: 84,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
    elevation: 5,
  },
  logoEmoji: {
    fontSize: 40,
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
    gap: 18,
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
  secondaryAction: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: Colors.textMuted,
    textAlign: "center",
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
