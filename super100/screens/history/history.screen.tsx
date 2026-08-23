import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import { Colors } from "@constants/Colors";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import { AttemptHistoryItem, fetchMyAttempts } from "@utils/api";

export default function HistoryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ focus?: string }>();

  const [attempts, setAttempts] = useState<AttemptHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchMyAttempts();
      setAttempts(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load your history.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Quiz History"
        subtitle="Your previous attempts & scores"
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {loading ? (
          <LoadingView label="Loading attempts..." />
        ) : error && attempts.length === 0 ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : attempts.length === 0 ? (
          <EmptyState
            emoji="🗂️"
            title="No history yet"
            message="Complete a quiz and your results will show up here."
          />
        ) : (
          attempts.map((attempt) => {
            const passed = attempt.percentage >= 40;
            return (
              <Pressable
                key={attempt._id}
                style={[
                  styles.card,
                  params.focus === attempt._id && styles.cardFocus,
                ]}
                onPress={() =>
                  router.push({
                    pathname: "/(routes)/quiz-result/[id]",
                    params: { id: attempt._id },
                  })
                }
              >
                <View style={styles.badge}>
                  <Ionicons
                    name={passed ? "checkmark" : "close"}
                    size={16}
                    color="#FFFFFF"
                  />
                </View>

                <View style={styles.info}>
                  <Text style={styles.title} numberOfLines={1}>
                    {attempt.quizTitle}
                  </Text>
                  <Text style={styles.meta}>
                    {attempt.category ? `${attempt.category} · ` : ""}
                    {new Date(attempt.submittedAt ?? "").toLocaleDateString()}
                  </Text>
                  <Text style={styles.breakdown}>
                    ✔ {attempt.correctCount}   ✘ {attempt.wrongCount}   —{" "}
                    {attempt.skippedCount} skipped ·{" "}
                    {Math.floor(attempt.timeTaken / 60)}m
                  </Text>
                </View>

                <View style={[styles.scoreBox, passed && styles.scoreBoxPass]}>
                  <Text style={styles.scoreMain}>
                    {attempt.score}/{attempt.totalMarks}
                  </Text>
                  <Text style={styles.scorePct}>{attempt.percentage}%</Text>
                </View>
              </Pressable>
            );
          })
        )}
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
    gap: 12,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 14,
  },
  cardFocus: {
    borderColor: Colors.primary,
    borderWidth: 2,
  },
  badge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  info: {
    flex: 1,
    gap: 3,
  },
  title: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14.5,
    color: Colors.textPrimary,
  },
  meta: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  breakdown: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  scoreBox: {
    alignItems: "flex-end",
    backgroundColor: "#FEF4F3",
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
  },
  scoreBoxPass: {
    backgroundColor: "#F2FBF5",
  },
  scoreMain: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  scorePct: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 11,
    color: Colors.textMuted,
  },
});
