import AuthShell, { FormBanner } from "@components/auth/auth.shell";
import TextField from "@components/auth/TextField";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import { useAuth } from "@hooks/useAuth";
import { resetPassword } from "@utils/api";
import { Link, useLocalSearchParams, useRouter } from "expo-router";
import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, type TextInputInstance } from "react-native";

interface FormErrors {
  password?: string;
  confirm?: string;
}

export default function ResetPasswordScreen() {
  const { token } = useLocalSearchParams<{ token?: string }>();
  const { status, signOut } = useAuth();
  const router = useRouter();
  const confirmRef = useRef<TextInputInstance>(null);

  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<FormErrors>({});
  const [formError, setFormError] = useState<string | null>(
    token ? null : "This reset link is invalid. Please request a new one.",
  );
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    if (done) {
      router.replace("/login");
      return;
    }
    if (!token) {
      router.replace("/forgot-password");
      return;
    }

    setFormError(null);
    const nextErrors: FormErrors = {};
    if (password.length < 6) {
      nextErrors.password = "Password must be at least 6 characters";
    }
    if (confirm !== password) {
      nextErrors.confirm = "Passwords do not match";
    }
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0 || submitting) return;

    setSubmitting(true);
    try {
      await resetPassword({ token, password });
      // the backend signs out every device, so drop any local session too
      if (status === "authenticated") await signOut();
      setDone(true);
    } catch (error) {
      setFormError(
        error instanceof Error
          ? error.message
          : "Unable to reset your password. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Set a new password 🔒"
      subtitle="Choose a strong password you haven't used before"
      footer={
        <>
          <Text style={styles.footerText}>Link expired?</Text>
          <Link href="/forgot-password" asChild>
            <Pressable hitSlop={8}>
              <Text style={styles.footerLink}>Request a new one</Text>
            </Pressable>
          </Link>
        </>
      }
    >
      {formError ? <FormBanner tone="error" message={formError} /> : null}
      {done ? (
        <FormBanner
          tone="success"
          message="Your password has been reset. Please log in with your new password."
        />
      ) : null}

      {token && !done ? (
        <>
          <TextField
            label="New password"
            icon="lock-closed-outline"
            placeholder="At least 6 characters"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="next"
            onSubmitEditing={() => confirmRef.current?.focus()}
            submitBehavior="submit"
            value={password}
            onChangeText={(value) => {
              setPassword(value);
              if (errors.password)
                setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            error={errors.password}
          />

          <TextField
            ref={confirmRef}
            label="Confirm password"
            icon="lock-closed-outline"
            placeholder="Re-enter your password"
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={() => void handleSubmit()}
            value={confirm}
            onChangeText={(value) => {
              setConfirm(value);
              if (errors.confirm)
                setErrors((prev) => ({ ...prev, confirm: undefined }));
            }}
            error={errors.confirm}
          />
        </>
      ) : null}

      <PrimaryButton
        label={done ? "Go to login" : token ? "Reset password" : "Request new link"}
        onPress={() => void handleSubmit()}
        loading={submitting}
      />
    </AuthShell>
  );
}

const styles = StyleSheet.create({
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
