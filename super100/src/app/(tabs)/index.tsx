import { Colors } from "@constants/Colors";
import { useAuth } from "@hooks/useAuth";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import React from "react";
import {
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function Home() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleLogout = async () => {
    await signOut();
    router.replace("/login");
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 32, paddingBottom: insets.bottom + 32 },
      ]}
    >
      <Text style={styles.emoji}>🎓</Text>
      <Text style={styles.title}>Hi, {user?.name ?? "Student"}!</Text>
      <Text style={styles.subtitle}>
        {user?.email ?? "Welcome to Super100"}
      </Text>
      <Text style={styles.note}>
        Your home screen is coming soon. Exam-wise notes, mock tests and
        analytics are on the way.
      </Text>

      <View style={styles.logoutWrap}>
        <PrimaryButton label="Logout" onPress={() => void handleLogout()} />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  content: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
  emoji: {
    fontSize: 56,
  },
  title: {
    fontFamily: "Raleway_700Bold",
    fontSize: 26,
    color: Colors.textPrimary,
  },
  subtitle: {
    fontFamily: "Nunito_400Regular",
    fontSize: 15,
    color: Colors.textMuted,
  },
  note: {
    fontFamily: "Nunito_400Regular",
    fontSize: 14,
    lineHeight: 22,
    color: Colors.textMuted,
    textAlign: "center",
    marginTop: 8,
  },
  logoutWrap: {
    width: "100%",
    marginTop: 28,
  },
});
