import { Colors } from "@constants/Colors";
import { useAuth } from "@hooks/useAuth";
import React, { useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import {
  changePassword,
  updateProfileInfo,
} from "@utils/api";
import StudyAnalytics from "./study.analytics";

interface MenuItemProps {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  danger?: boolean;
}

function MenuItem({ icon, label, onPress, danger }: MenuItemProps) {
  return (
    <Pressable style={styles.menuItem} onPress={onPress}>
      <View
        style={[styles.menuIconWrap, danger && styles.menuIconWrapDanger]}
      >
        <Ionicons name={icon} size={17} color={danger ? "#D93025" : Colors.primaryDark} />
      </View>
      <Text style={[styles.menuLabel, danger && styles.menuLabelDanger]}>
        {label}
      </Text>
      <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
    </Pressable>
  );
}

export default function ProfileScreen() {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [editVisible, setEditVisible] = useState(false);
  const [name, setName] = useState(user?.name ?? "");
  const [savingName, setSavingName] = useState(false);

  const [passwordVisible, setPasswordVisible] = useState(false);
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const handleSaveName = async () => {
    if (!name.trim()) {
      Alert.alert("Validation", "Name cannot be empty.");
      return;
    }
    if (savingName) return;
    setSavingName(true);
    try {
      await updateProfileInfo({ name: name.trim() });
      setEditVisible(false);
      Alert.alert("Updated", "Your profile has been updated.");
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not update your profile.",
      );
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async () => {
    if (!oldPassword || !newPassword || !confirmPassword) {
      Alert.alert("Validation", "Please fill in all password fields.");
      return;
    }
    if (newPassword.length < 6) {
      Alert.alert("Validation", "New password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert("Validation", "New passwords do not match.");
      return;
    }
    if (savingPassword) return;
    setSavingPassword(true);
    try {
      await changePassword({ oldPassword, newPassword });
      setPasswordVisible(false);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      Alert.alert("Success", "Your password has been changed.");
    } catch (err) {
      Alert.alert(
        "Error",
        err instanceof Error ? err.message : "Could not change your password.",
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = () => {
    Alert.alert("Log Out", "Are you sure you want to log out?", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Log Out",
        style: "destructive",
        onPress: () => void signOut(),
      },
    ]);
  };

  const initials = (user?.name ?? "?")
    .split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 14, paddingBottom: insets.bottom + 90 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* header card */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text allowFontScaling={false} style={styles.avatarText}>
              {initials}
            </Text>
          </View>
          <Text style={styles.name}>{user?.name}</Text>
          <Text style={styles.email}>{user?.email}</Text>

          {user?.examType || user?.targetYear ? (
            <View style={styles.chipRow}>
              {user.examType ? (
                <View style={styles.chip}>
                  <Ionicons name="medical-outline" size={12} color={Colors.primaryDark} />
                  <Text style={styles.chipText}>{user.examType}</Text>
                </View>
              ) : null}
              {user.targetYear ? (
                <View style={styles.chip}>
                  <Ionicons name="calendar-outline" size={12} color={Colors.primaryDark} />
                  <Text style={styles.chipText}>{user.targetYear}</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          <Pressable
            style={styles.editButton}
            onPress={() => {
              setName(user?.name ?? "");
              setEditVisible(true);
            }}
          >
            <Ionicons name="create-outline" size={15} color={Colors.textOnPrimary} />
            <Text style={styles.editButtonText}>Edit Name</Text>
          </Pressable>
        </View>

        {/* quick stats */}
        <View style={styles.quickStatsRow}>
          <Pressable
            style={styles.quickStat}
            onPress={() => router.push("/(routes)/history")}
          >
            <Ionicons name="document-text-outline" size={19} color={Colors.primaryDark} />
            <Text style={styles.quickStatLabel}>My History</Text>
          </Pressable>
          <Pressable
            style={styles.quickStat}
            onPress={() => router.push("/(routes)/payments")}
          >
            <Ionicons name="card-outline" size={19} color={Colors.primaryDark} />
            <Text style={styles.quickStatLabel}>Payments</Text>
          </Pressable>
          <Pressable
            style={styles.quickStat}
            onPress={() => router.push("/(routes)/notifications")}
          >
            <Ionicons name="notifications-outline" size={19} color={Colors.primaryDark} />
            <Text style={styles.quickStatLabel}>Alerts</Text>
          </Pressable>
        </View>

        {/* full progress tracker */}
        <Pressable
          style={styles.progressLink}
          onPress={() => router.push("/(routes)/progress")}
        >
          <Ionicons name="analytics" size={20} color="#FFFFFF" />
          <View style={{ flex: 1 }}>
            <Text style={styles.progressLinkTitle}>View My Progress</Text>
            <Text style={styles.progressLinkSub}>
              Weekly goal, subject strengths & achievements
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
        </Pressable>

        {/* study analytics */}
        <StudyAnalytics />

        {/* account section */}
        <Text style={styles.sectionTitle}>Account</Text>
        <View style={styles.menuGroup}>
          <MenuItem
            icon="key-outline"
            label="Change Password"
            onPress={() => setPasswordVisible(true)}
          />
          <MenuItem
            icon="settings-outline"
            label="Settings & Preferences"
            onPress={() => router.push("/(routes)/settings")}
          />
        </View>

        <Text style={styles.sectionTitle}>Other</Text>
        <View style={styles.menuGroup}>
          <MenuItem
            icon="log-out-outline"
            label="Log Out"
            danger
            onPress={handleLogout}
          />
        </View>

        <Text style={styles.version}>Super100 · v1.0.0</Text>
      </ScrollView>

      {/* edit name modal */}
      <Modal visible={editVisible} transparent animationType="fade">
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          <Pressable style={styles.modalBackdrop} onPress={() => setEditVisible(false)}>
            <Pressable style={styles.modalCard} onPress={() => undefined}>
              <Text style={styles.modalTitle}>Edit Name</Text>
              <TextInput
                style={styles.input}
                value={name}
                onChangeText={setName}
                placeholder="Your full name"
                placeholderTextColor="#9AABC2"
                autoCapitalize="words"
              />
              <View style={styles.modalActions}>
                <Pressable
                  style={[styles.modalButton, styles.modalButtonGhost]}
                  onPress={() => setEditVisible(false)}
                >
                  <Text style={styles.modalButtonGhostText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[styles.modalButton, savingName && styles.modalButtonDisabled]}
                  onPress={() => void handleSaveName()}
                  disabled={savingName}
                >
                  <Text style={styles.modalButtonText}>
                    {savingName ? "Saving..." : "Save"}
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>

      {/* change password modal */}
      <Modal visible={passwordVisible} transparent animationType="fade">
        <KeyboardAvoidingView style={styles.flex} behavior="padding">
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setPasswordVisible(false)}
          >
            <Pressable style={styles.modalCard} onPress={() => undefined}>
              <Text style={styles.modalTitle}>Change Password</Text>
              <TextInput
                style={styles.input}
                value={oldPassword}
                onChangeText={setOldPassword}
                placeholder="Current password"
                placeholderTextColor="#9AABC2"
                secureTextEntry
              />
              <TextInput
                style={styles.input}
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="New password (min 6 chars)"
                placeholderTextColor="#9AABC2"
                secureTextEntry
              />
              <TextInput
                style={styles.input}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Confirm new password"
                placeholderTextColor="#9AABC2"
                secureTextEntry
              />
              <View style={styles.modalActions}>
                <Pressable
                  style={[styles.modalButton, styles.modalButtonGhost]}
                  onPress={() => setPasswordVisible(false)}
                >
                  <Text style={styles.modalButtonGhostText}>Cancel</Text>
                </Pressable>
                <Pressable
                  style={[
                    styles.modalButton,
                    savingPassword && styles.modalButtonDisabled,
                  ]}
                  onPress={() => void handleChangePassword()}
                  disabled={savingPassword}
                >
                  <Text style={styles.modalButtonText}>
                    {savingPassword ? "Updating..." : "Update"}
                  </Text>
                </Pressable>
              </View>
            </Pressable>
          </Pressable>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  progressLink: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.primaryDark,
    borderRadius: 16,
    padding: 14,
  },
  progressLinkTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 15,
    color: "#FFFFFF",
  },
  progressLinkSub: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: "rgba(255,255,255,0.8)",
    marginTop: 2,
  },
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  content: {
    paddingHorizontal: 16,
    gap: 16,
  },
  profileCard: {
    backgroundColor: Colors.background,
    borderRadius: 20,
    alignItems: "center",
    paddingVertical: 22,
    paddingHorizontal: 16,
    gap: 6,
    shadowColor: Colors.primaryDeep,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  avatar: {
    width: 76,
    height: 76,
    borderRadius: 26,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 6,
  },
  avatarText: {
    fontFamily: "Raleway_700Bold",
    fontSize: 27,
    color: "#FFFFFF",
  },
  name: {
    fontFamily: "Raleway_700Bold",
    fontSize: 20,
    color: Colors.textPrimary,
  },
  email: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13,
    color: Colors.textMuted,
  },
  chipRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 8,
    flexWrap: "wrap",
    justifyContent: "center",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.chipBackground,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 9,
  },
  chipText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 11.5,
    color: Colors.primaryDark,
  },
  editButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginTop: 12,
  },
  editButtonText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12.5,
    color: Colors.textOnPrimary,
  },
  quickStatsRow: {
    flexDirection: "row",
    gap: 10,
  },
  quickStat: {
    flex: 1,
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.background,
    borderRadius: 15,
    paddingVertical: 13,
  },
  quickStatLabel: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 11,
    color: Colors.textMuted,
  },
  sectionTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 15,
    color: Colors.textPrimary,
    marginLeft: 4,
  },
  menuGroup: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    overflow: "hidden",
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F5FB",
  },
  menuIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  menuIconWrapDanger: {
    backgroundColor: "#FEF4F3",
  },
  menuLabel: {
    flex: 1,
    fontFamily: "Nunito_600SemiBold",
    fontSize: 14,
    color: Colors.textPrimary,
  },
  menuLabelDanger: {
    color: "#D93025",
  },
  version: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
    textAlign: "center",
    opacity: 0.7,
    marginTop: 4,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(11,31,58,0.5)",
    alignItems: "center",
    justifyContent: "center",
    padding: 28,
  },
  modalCard: {
    width: "100%",
    backgroundColor: Colors.background,
    borderRadius: 20,
    padding: 18,
    gap: 12,
  },
  modalTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 17,
    color: Colors.textPrimary,
  },
  input: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 13,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontFamily: "Nunito_400Regular",
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: Colors.softBackground,
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 4,
  },
  modalButton: {
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
    backgroundColor: Colors.primary,
  },
  modalButtonDisabled: {
    opacity: 0.55,
  },
  modalButtonText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: "#FFFFFF",
  },
  modalButtonGhost: {
    backgroundColor: Colors.chipBackground,
  },
  modalButtonGhostText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: Colors.textMuted,
  },
});
