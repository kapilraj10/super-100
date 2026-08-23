import { Colors } from "@constants/Colors";
import React from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from "react-native";

export function LoadingView({ label = "Loading..." }: { label?: string }) {
  return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={Colors.primary} />
      <Text style={styles.label}>{label}</Text>
    </View>
  );
}

export function EmptyState({
  emoji = "📭",
  title,
  message,
}: {
  emoji?: string;
  title: string;
  message?: string;
}) {
  return (
    <View style={styles.center}>
      <Text allowFontScaling={false} style={styles.emoji}>
        {emoji}
      </Text>
      <Text style={styles.title}>{title}</Text>
      {message ? <Text style={styles.message}>{message}</Text> : null}
    </View>
  );
}

export function ErrorState({
  message = "Something went wrong. Please try again.",
  onRetry,
}: {
  message?: string;
  onRetry?: () => void;
}) {
  return (
    <View style={styles.center}>
      <Text allowFontScaling={false} style={styles.emoji}>
        ⚠️
      </Text>
      <Text style={styles.title}>Oops!</Text>
      <Text style={styles.message}>{message}</Text>
      {onRetry ? (
        <Pressable onPress={onRetry} style={styles.retryButton} hitSlop={6}>
          <Text style={styles.retryLabel}>Try Again</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    paddingVertical: 48,
    paddingHorizontal: 32,
  },
  emoji: {
    fontSize: 44,
  },
  label: {
    fontFamily: "Nunito_400Regular",
    fontSize: 14,
    color: Colors.textMuted,
  },
  title: {
    fontFamily: "Raleway_700Bold",
    fontSize: 18,
    color: Colors.textPrimary,
  },
  message: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13.5,
    color: Colors.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },
  retryButton: {
    marginTop: 8,
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 22,
    paddingVertical: 10,
  },
  retryLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.textOnPrimary,
  },
});
