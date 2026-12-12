import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { AttemptDetail, fetchAttempt } from "@utils/api";

function ResultRing({ percentage }: { percentage: number }) {
  const passed = percentage >= 40;
  return (
    <View style={styles.ringWrap}>
      <View
        style={[
          styles.ring,
          { borderColor: passed ? "#EAF7EF" : "#FDECEC" },
        ]}
      >
        <Text
          allowFontScaling={false}
          style={[styles.ringValue, { color: passed ? "#1D7A46" : "#D93025" }]}
        >
          {percentage}%
        </Text>
        <Text allowFontScaling={false} style={styles.ringLabel}>
          Score
        </Text>
      </View>
    </View>
  );
}

export default function QuizResultScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [attempt, setAttempt] = useState<AttemptDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    setError(null);
    try {
      const data = await fetchAttempt(id, true);
      setAttempt(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load this result.",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.screen}>
        <LoadingView label="Loading your result..." />
      </View>
    );
  }

  if (error || !attempt) {
    return (
      <View style={styles.screen}>
        <ErrorState message={error ?? "Result not found."} onRetry={() => void load()} />
      </View>
    );
  }

  const passed = attempt.percentage >= 40;

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* hero */}
        <LinearGradient
          colors={passed ? ["#1D7A46", "#2EA36A"] : [...Colors.gradient]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <Text allowFontScaling={false} style={styles.heroEmoji}>
            {passed ? "🏆" : "💪"}
          </Text>
          <Text style={styles.heroTitle}>
            {passed ? "Well Done!" : "Keep Practicing!"}
          </Text>
          <Text style={styles.heroSubtitle}>{attempt.quiz.title}</Text>

          <View style={styles.heroScoreRow}>
            <Text allowFontScaling={false} style={styles.heroScore}>
              {attempt.score}
            </Text>
            <Text allowFontScaling={false} style={styles.heroOutOf}>
              /{attempt.totalMarks}
            </Text>
          </View>
          <ResultRing percentage={attempt.percentage} />
        </LinearGradient>

        {/* stat grid */}
        <View style={styles.statGrid}>
          <View style={[styles.statCard, styles.correctCard]}>
            <Ionicons name="checkmark-circle" size={19} color="#1D7A46" />
            <Text style={[styles.statValue, { color: "#1D7A46" }]}>
              {attempt.correctCount}
            </Text>
            <Text style={styles.statLabel}>Correct</Text>
          </View>
          <View style={[styles.statCard, styles.wrongCard]}>
            <Ionicons name="close-circle" size={19} color="#D93025" />
            <Text style={[styles.statValue, { color: "#D93025" }]}>
              {attempt.wrongCount}
            </Text>
            <Text style={styles.statLabel}>Wrong</Text>
          </View>
          <View style={[styles.statCard, styles.skippedCard]}>
            <Ionicons name="remove-circle-outline" size={19} color="#B45309" />
            <Text style={[styles.statValue, { color: "#B45309" }]}>
              {attempt.skippedCount}
            </Text>
            <Text style={styles.statLabel}>Skipped</Text>
          </View>
          <View style={[styles.statCard]}>
            <Ionicons name="time-outline" size={19} color={Colors.primaryDark} />
            <Text style={[styles.statValue, { color: Colors.primaryDark }]}>
              {Math.floor(attempt.timeTaken / 60)}m {attempt.timeTaken % 60}s
            </Text>
            <Text style={styles.statLabel}>Time</Text>
          </View>
        </View>

        {/* actions */}
        <PrimaryButton
          label="Review Answers"
          onPress={() =>
            router.push({
              pathname: "/(routes)/quiz-review/[id]",
              params: { id: String(attempt._id) },
            })
          }
        />

        <View style={{ flexDirection: "row", gap: 10 }}>
          <Pressable style={styles.secondaryButton} onPress={() => router.back()}>
            <Text style={styles.secondaryLabel}>Back to Dashboard</Text>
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
    paddingTop: 24,
    paddingBottom: 40,
    gap: 16,
  },
  hero: {
    borderRadius: 22,
    alignItems: "center",
    paddingVertical: 26,
    paddingHorizontal: 20,
    gap: 8,
    elevation: 4,
    shadowColor: Colors.primaryDeep,
    shadowOpacity: 0.2,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 8 },
  },
  heroEmoji: {
    fontSize: 42,
  },
  heroTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 23,
    color: "#FFFFFF",
  },
  heroSubtitle: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13.5,
    color: "#E3F0FF",
    textAlign: "center",
  },
  heroScoreRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    marginTop: 6,
  },
  heroScore: {
    fontFamily: "Raleway_700Bold",
    fontSize: 52,
    lineHeight: 58,
    color: "#FFFFFF",
  },
  heroOutOf: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 20,
    color: "#CFE4FA",
    paddingBottom: 8,
  },
  ringWrap: {
    marginTop: 6,
  },
  ring: {
    width: 92,
    height: 92,
    borderRadius: 46,
    borderWidth: 6,
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  ringValue: {
    fontFamily: "Raleway_700Bold",
    fontSize: 20,
  },
  ringLabel: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 10,
    color: Colors.textMuted,
  },
  statGrid: {
    flexDirection: "row",
    gap: 9,
  },
  statCard: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: 15,
    alignItems: "center",
    paddingVertical: 12,
    gap: 3,
  },
  correctCard: {
    backgroundColor: "#F2FBF5",
  },
  wrongCard: {
    backgroundColor: "#FEF4F3",
  },
  skippedCard: {
    backgroundColor: "#FFF9EC",
  },
  statValue: {
    fontFamily: "Raleway_700Bold",
    fontSize: 17,
  },
  statLabel: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 10.5,
    color: Colors.textMuted,
  },
  secondaryButton: {
    flex: 1,
    height: 50,
    borderRadius: 15,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.textPrimary,
  },
});
