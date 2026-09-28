import AppLogo from "@components/common/app.logo";
import { Colors } from "@constants/Colors";
import { LinearGradient } from "expo-linear-gradient";
import React from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

interface AuthShellProps {
  title: string;
  subtitle: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  // optional content shown between the logo and the card (e.g. step indicator)
  top?: React.ReactNode;
}

// shared chrome for login / register: soft brand backdrop, the Super 100 logo
// and a raised card that holds the form
export default function AuthShell({
  title,
  subtitle,
  children,
  footer,
  top,
}: AuthShellProps) {
  const insets = useSafeAreaInsets();

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <LinearGradient
        colors={["#DDEEFF", "#F5F9FF", "#FFFFFF"]}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.blob, styles.blobTop]} />
      <View style={[styles.blob, styles.blobSide]} />

      <ScrollView
        style={styles.flex}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 20, paddingBottom: insets.bottom + 28 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.logoBadge}>
          <AppLogo width={190} />
        </View>

        {top}

        <View style={styles.card}>
          <View style={styles.heading}>
            <Text style={styles.title}>{title}</Text>
            <Text style={styles.subtitle}>{subtitle}</Text>
          </View>
          {children}
        </View>

        {footer ? <View style={styles.footer}>{footer}</View> : null}

        <Text style={styles.tagline}>
          Nepal’s focused CEE / MBBS entrance preparation
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function FormBanner({
  tone,
  message,
}: {
  tone: "error" | "info" | "success";
  message: string;
}) {
  const palette = {
    error: { bg: Colors.dangerSoft, border: "#F5B7B9" },
    info: { bg: "#EAF4FF", border: "#BFDDFB" },
    success: { bg: Colors.successSoft, border: "#A7DDBF" },
  }[tone];
  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: palette.bg, borderColor: palette.border },
      ]}
    >
      <Text style={styles.bannerText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    flexGrow: 1,
    paddingHorizontal: 20,
    justifyContent: "center",
    gap: 20,
  },
  blob: {
    position: "absolute",
    borderRadius: 999,
    backgroundColor: Colors.primary,
    opacity: 0.08,
  },
  blobTop: {
    width: 260,
    height: 260,
    top: -90,
    right: -80,
  },
  blobSide: {
    width: 180,
    height: 180,
    top: 180,
    left: -110,
    backgroundColor: Colors.accent,
    opacity: 0.05,
  },
  logoBadge: {
    alignSelf: "center",
    backgroundColor: Colors.background,
    borderRadius: 28,
    paddingHorizontal: 18,
    paddingVertical: 14,
    shadowColor: Colors.primaryDeep,
    shadowOpacity: 0.1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  card: {
    backgroundColor: Colors.background,
    borderRadius: 26,
    padding: 22,
    gap: 16,
    borderWidth: 1,
    borderColor: "#E8F0FA",
    shadowColor: Colors.primaryDeep,
    shadowOpacity: 0.08,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 3,
  },
  heading: {
    gap: 4,
    marginBottom: 2,
  },
  title: {
    fontFamily: "Raleway_700Bold",
    fontSize: 25,
    color: Colors.textPrimary,
  },
  subtitle: {
    fontFamily: "Nunito_400Regular",
    fontSize: 14.5,
    lineHeight: 20,
    color: Colors.textMuted,
  },
  footer: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  tagline: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: "#8FA3BA",
    textAlign: "center",
  },
  banner: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  bannerText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13.5,
    lineHeight: 19,
    color: Colors.textPrimary,
  },
});
