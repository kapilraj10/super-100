import OptionSelector from "@components/onboarding/OptionSelector";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import ScreenHeader from "@components/common/screen.header";
import { Colors } from "@constants/Colors";
import { EXAM_TYPES, TARGET_YEARS } from "@screens/onboarding/onboarding.data";
import React, { useState } from "react";
import { Alert, Linking, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { updateProfileInfo, deleteMyAccount } from "@utils/api";
import { useAuth } from "@hooks/useAuth";

const PRIVACY_POLICY_URL = "https://super100.com/policy";
const DELETE_ACCOUNT_URL = "https://super100.com/delete-account";

export default function SettingsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, signOut } = useAuth();

  const [examType, setExamType] = useState<string | null>(null);
  const [targetYear, setTargetYear] = useState<string | null>(null);
  const [loadedUserId, setLoadedUserId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (user && user._id !== loadedUserId) {
    setLoadedUserId(user._id);
    setExamType(user?.examType || null);
    setTargetYear(user?.targetYear || null);
  }

  const handleSave = async () => {
    if (saving) return;
    if (!examType || !targetYear) {
      Alert.alert("Preferences", "Please select both your exam and target year.");
      return;
    }
    setSaving(true);
    try {
      await updateProfileInfo({ examType, targetYear });
      Alert.alert("Saved", "Your preferences have been updated.");
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not save preferences.",
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmDeleteInApp = () => {
    Alert.alert(
      "Delete Account",
      "This will permanently delete your account, courses, and study data. This cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        { text: "Delete my account", style: "destructive", onPress: () => void performDeleteInApp() },
      ],
    );
  };

  const performDeleteInApp = async () => {
    if (deleting) return;
    setDeleting(true);
    try {
      await deleteMyAccount();
      await signOut();
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not delete your account. Please try again.",
      );
    } finally {
      setDeleting(false);
    }
  };

  const openDeleteWeb = () => {
    void Linking.openURL(DELETE_ACCOUNT_URL);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Settings"
        subtitle="Exam preferences & app info"
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 30 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionTitle}>Preparation Preferences</Text>
        <Text style={styles.sectionHint}>
          We use these to recommend the right quizzes for you.
        </Text>

        <View style={styles.card}>
          <OptionSelector
            label="Your Target Exam"
            options={EXAM_TYPES}
            value={examType}
            onChange={setExamType}
          />
          <OptionSelector
            label="Target Year"
            options={TARGET_YEARS}
            value={targetYear}
            onChange={setTargetYear}
          />
          <PrimaryButton
            label="Save Preferences"
            loading={saving}
            onPress={() => void handleSave()}
          />
        </View>

        <Text style={styles.sectionTitle}>About</Text>
        <View style={styles.aboutCard}>
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>App</Text>
            <Text style={styles.aboutValue}>Super100</Text>
          </View>
          <View style={styles.aboutDivider} />
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Version</Text>
            <Text style={styles.aboutValue}>1.0.0</Text>
          </View>
          <View style={styles.aboutDivider} />
          <View style={styles.aboutRow}>
            <Text style={styles.aboutLabel}>Purpose</Text>
            <Text style={[styles.aboutValue, { flex: 1, textAlign: "right" }]}>
              Medical entrance preparation
            </Text>
          </View>
          <View style={styles.aboutDivider} />
          <Pressable
            onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)}
            style={({ pressed }) => [styles.aboutRow, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.aboutLabel}>Privacy Policy</Text>
            <Text style={styles.aboutLink}>View</Text>
          </Pressable>
        </View>

        <Text style={styles.sectionTitle}>Account</Text>
        <View style={styles.aboutCard}>
          <Pressable
            onPress={confirmDeleteInApp}
            disabled={deleting}
            style={({ pressed }) => [styles.aboutRow, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.aboutDangerLabel}>
              {deleting ? "Deleting account..." : "Delete Account"}
            </Text>
            <Text style={styles.aboutDangerLink}>In-app</Text>
          </Pressable>
          <View style={styles.aboutDivider} />
          <Pressable
            onPress={openDeleteWeb}
            style={({ pressed }) => [styles.aboutRow, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.aboutLabel}>Delete Account</Text>
            <Text style={styles.aboutLink}>
              {deleting ? "Deleting..." : "Web"}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  content: {
    padding: 16,
    gap: 14,
  },
  sectionTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 16,
    color: Colors.textPrimary,
    marginTop: 4,
  },
  sectionHint: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    color: Colors.textMuted,
    marginTop: -8,
  },
  card: {
    backgroundColor: Colors.background,
    borderRadius: 18,
    padding: 16,
    gap: 22,
  },
  aboutCard: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    paddingHorizontal: 15,
  },
  aboutRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 13,
  },
  aboutDivider: {
    height: 1,
    backgroundColor: "#F0F5FB",
  },
  aboutLabel: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13.5,
    color: Colors.textMuted,
  },
  aboutValue: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  aboutLink: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: Colors.primary,
  },
  aboutDangerLabel: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13.5,
    color: "#DC2626",
  },
  aboutDangerLink: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: "#DC2626",
  },
});
