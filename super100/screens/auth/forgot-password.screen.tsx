import AuthShell, { FormBanner } from "@components/auth/auth.shell";
import TextField from "@components/auth/TextField";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import { requestPasswordReset } from "@utils/api";
import { Link } from "expo-router";
import React, { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | undefined>();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentMessage, setSentMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setFormError(null);
    const value = email.trim();
    if (!value) {
      setError("Email is required");
      return;
    }
    if (!EMAIL_REGEX.test(value)) {
      setError("Please enter a valid email address");
      return;
    }
    if (submitting) return;

    setSubmitting(true);
    try {
      setSentMessage(await requestPasswordReset(value));
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : "Unable to send the reset link. Please try again.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthShell
      title="Forgot password? 🔑"
      subtitle="Enter your email and we'll send you a link to reset it"
      footer={
        <>
          <Text style={styles.footerText}>Remembered it?</Text>
          <Link href="/login" asChild>
            <Pressable hitSlop={8}>
              <Text style={styles.footerLink}>Back to login</Text>
            </Pressable>
          </Link>
        </>
      }
    >
      {formError ? <FormBanner tone="error" message={formError} /> : null}
      {sentMessage ? (
        <FormBanner
          tone="success"
          message={`${sentMessage} Open the link on this phone to reset your password in the app. It expires in 15 minutes.`}
        />
      ) : null}

      <TextField
        label="Email"
        icon="mail-outline"
        placeholder="you@example.com"
        keyboardType="email-address"
        autoCapitalize="none"
        autoComplete="email"
        textContentType="emailAddress"
        returnKeyType="send"
        onSubmitEditing={() => void handleSubmit()}
        value={email}
        onChangeText={(value) => {
          setEmail(value);
          if (error) setError(undefined);
        }}
        error={error}
      />

      <PrimaryButton
        label={sentMessage ? "Resend link" : "Send reset link"}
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
