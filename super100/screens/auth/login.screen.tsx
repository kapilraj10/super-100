import AuthShell, { FormBanner } from "@components/auth/auth.shell";
import TextField from "@components/auth/TextField";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@hooks/useAuth";
import {
  ApiAbortError,
  ApiError,
  ApiNetworkError,
  ApiTimeoutError,
} from "@utils/api";
import React, { useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View, type TextInputInstance } from "react-native";
import { Link, useRouter } from "expo-router";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const HIGHLIGHTS: Array<{ icon: keyof typeof Ionicons.glyphMap; label: string }> = [
  { icon: "play-circle", label: "Video lessons" },
  { icon: "document-text", label: "Notes & slides" },
  { icon: "trophy", label: "Mock tests" },
];

interface FormErrors {
  email?: string;
  password?: string;
}

export default function LoginScreen() {
  const { signIn } = useAuth();
  const router = useRouter();
  const passwordRef = useRef<TextInputInstance>(null);
  const loginControllerRef = useRef<AbortController | null>(null);
  const submittingRef = useRef(false);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(
    () => () => {
      loginControllerRef.current?.abort();
      loginControllerRef.current = null;
    },
    [],
  );

  const handleSubmit = async () => {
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
    if (Object.keys(nextErrors).length > 0 || submittingRef.current) return;

    submittingRef.current = true;
    setSubmitting(true);
    const controller = new AbortController();
    loginControllerRef.current = controller;
    try {
      await signIn(email.trim().toLowerCase(), password, controller.signal);
      router.replace("/(tabs)");
    } catch (error) {
      if (error instanceof ApiAbortError || controller.signal.aborted) return;
      if (error instanceof ApiTimeoutError || error instanceof ApiNetworkError) {
        setFormError(error.message);
      } else if (error instanceof ApiError && error.status === 429) {
        setFormError("Too many login attempts. Please wait a moment and try again.");
      } else if (error instanceof ApiError) {
        setFormError(error.message || "We couldn't sign you in. Check your details and try again.");
      } else if (error instanceof Error) {
        setFormError(error.message || "Unable to log in right now. Please try again.");
      } else {
        setFormError("Unable to log in right now. Please try again.");
      }
    } finally {
      if (loginControllerRef.current === controller) {
        loginControllerRef.current = null;
        submittingRef.current = false;
        setSubmitting(false);
      }
    }
  };

  return (
    <AuthShell
      title="Welcome back 👋"
      subtitle="Login to continue your CEE preparation"
      top={
        <View style={styles.highlights}>
          {HIGHLIGHTS.map((item) => (
            <View key={item.label} style={styles.highlight}>
              <Ionicons name={item.icon} size={14} color={Colors.primaryDark} />
              <Text style={styles.highlightText}>{item.label}</Text>
            </View>
          ))}
        </View>
      }
      footer={
        <>
          <Text style={styles.footerText}>New to Super 100?</Text>
          <Link href="/register" asChild>
            <Pressable hitSlop={8}>
              <Text style={styles.footerLink}>Create an account</Text>
            </Pressable>
          </Link>
        </>
      }
    >
      {formError ? <FormBanner tone="error" message={formError} /> : null}

      <TextField
        label="Email"
        icon="mail-outline"
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="next"
        onSubmitEditing={() => passwordRef.current?.focus()}
        submitBehavior="submit"
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
        }}
        error={errors.email}
      />

      <TextField
        ref={passwordRef}
        label="Password"
        icon="lock-closed-outline"
        placeholder="Enter your password"
        secureTextEntry
        autoCapitalize="none"
        autoComplete="password"
        textContentType="password"
        returnKeyType="go"
        onSubmitEditing={() => void handleSubmit()}
        value={password}
        onChangeText={(value) => {
          setPassword(value);
          if (errors.password)
            setErrors((prev) => ({ ...prev, password: undefined }));
        }}
        error={errors.password}
      />

      <Link href="/forgot-password" asChild>
        <Pressable hitSlop={8} style={styles.forgotWrap}>
          <Text style={styles.forgotText}>Forgot password?</Text>
        </Pressable>
      </Link>

      <PrimaryButton
        label="Login"
        onPress={() => void handleSubmit()}
        loading={submitting}
        disabled={submitting}
      />

      <View style={styles.secureRow}>
        <Ionicons name="shield-checkmark" size={13} color={Colors.success} />
        <Text style={styles.secureText}>Your account is protected & encrypted</Text>
      </View>
    </AuthShell>
  );
}

const styles = StyleSheet.create({
  highlights: {
    flexDirection: "row",
    justifyContent: "center",
    flexWrap: "wrap",
    gap: 8,
  },
  highlight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.85)",
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 999,
    paddingHorizontal: 11,
    paddingVertical: 6,
  },
  highlightText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12,
    color: Colors.primaryDeep,
  },
  forgotWrap: {
    alignSelf: "flex-end",
    marginTop: -6,
  },
  forgotText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: Colors.primaryDark,
  },
  secureRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  secureText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: Colors.textMuted,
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
