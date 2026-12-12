import { LoadingView, ErrorState } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useLocalSearchParams } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@hooks/useAuth";
import { readQuizDraft } from "@utils/quizDraft";

import { fetchQuizDetail, isMockClosed, mockNotice, QuizDetail } from "@utils/api";

export default function QuizDetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { user } = useAuth();
  const userId = user?._id;

  const [quiz, setQuiz] = useState<QuizDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [starting, setStarting] = useState(false);
  const navigating = useRef(false);
  const [hasDraft, setHasDraft] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  useFocusEffect(useCallback(() => {
    navigating.current = false;
    setStarting(false);
    let cancelled = false;
    setHasDraft(false);
    if (userId && id) {
      void readQuizDraft(`quiz-draft:${userId}:${id}`).then((draft) => {
        if (!cancelled) setHasDraft(Boolean(draft));
      });
    }
    return () => { cancelled = true; };
  }, [userId, id]));

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const data = await fetchQuizDetail(id);
      setQuiz(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load this quiz.",
      );
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleStart = () => {
    if (!id || navigating.current) return;
    navigating.current = true;
    setStarting(true);
    router.push({ pathname: "/(routes)/quiz-take/[id]", params: { id } });
  };

  const loadPreview = async () => {
    if (!id || previewLoading) return;
    setPreviewLoading(true);
    setPreviewError(null);
    try {
      setQuiz(await fetchQuizDetail(id, true));
    } catch (err) {
      setPreviewError(err instanceof Error ? err.message : "Could not load the preview.");
    } finally {
      setPreviewLoading(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Quiz" onBack={() => router.back()} />
        <LoadingView label="Loading quiz..." />
      </View>
    );
  }

  if (error || !quiz) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Quiz" onBack={() => router.back()} />
        <ErrorState
          message={error ?? "Quiz not found."}
          onRetry={() => void load()}
        />
      </View>
    );
  }

  const closed = isMockClosed(quiz);
  const notice = mockNotice(quiz);

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Quiz Details" onBack={() => router.back()} />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: 130 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroCard}>
          <View style={styles.categoryRow}>
            <View style={styles.categoryChip}>
              <Text style={styles.categoryText}>
                {quiz.unit ? `${quiz.category} · ${quiz.unit}` : quiz.category}
              </Text>
            </View>
            {quiz.isPremium ? (
              <View style={styles.premiumChip}>
                <Ionicons name="lock-closed" size={11} color="#B45309" />
                <Text style={styles.premiumText}>PREMIUM</Text>
              </View>
            ) : null}
          </View>

          <Text style={styles.title}>{quiz.title}</Text>
          <Text style={styles.description}>{quiz.description}</Text>
        </View>

        <View style={styles.metaGrid}>
          <View style={styles.metaCard}>
            <Ionicons name="help-circle-outline" size={20} color={Colors.primaryDark} />
            <Text style={styles.metaValue}>{quiz.questionCount ?? quiz.questions?.length}</Text>
            <Text style={styles.metaLabel}>Questions</Text>
          </View>
          <View style={styles.metaCard}>
            <Ionicons name="time-outline" size={20} color={Colors.primaryDark} />
            <Text style={styles.metaValue}>{quiz.durationMinutes}</Text>
            <Text style={styles.metaLabel}>Minutes</Text>
          </View>
          <View style={styles.metaCard}>
            <Ionicons name="star-outline" size={20} color={Colors.primaryDark} />
            <Text style={styles.metaValue}>{quiz.totalMarks ?? "—"}</Text>
            <Text style={styles.metaLabel}>Total Marks</Text>
          </View>
          <View style={styles.metaCard}>
            <Ionicons name="bar-chart-outline" size={20} color={Colors.primaryDark} />
            <Text style={styles.metaValue}>{quiz.difficulty.toUpperCase()}</Text>
            <Text style={styles.metaLabel}>Level</Text>
          </View>
        </View>

        {Boolean(quiz.questions?.length) ? (
          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>Questions</Text>
            <Text style={styles.sectionHint}>
              Answers are revealed after you submit
            </Text>
          </View>
        ) : null}

        {!closed && !quiz.questions && (
          <PrimaryButton
            label={previewError ? "Retry question preview" : "Preview Questions"}
            loading={previewLoading}
            onPress={() => void loadPreview()}
          />
        )}
        {previewError && <Text style={styles.sectionHint}>{previewError}</Text>}

        {quiz.questions?.map((question, index) => (
          <View key={index} style={styles.questionPreview}>
            <View style={styles.questionNumberWrap}>
              <Text style={styles.questionNumber}>{index + 1}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.questionText}>{question.questionText}</Text>
              <Text style={styles.optionsHint}>
                {question.options.length} options · {question.marks}{" "}
                {question.marks === 1 ? "mark" : "marks"}
              </Text>
            </View>
          </View>
        ))}
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          onPress={handleStart}
          disabled={starting || (closed && !hasDraft)}
          style={{ width: "100%" }}
        >
          <View style={[styles.startButton, (starting || (closed && !hasDraft)) && styles.startDisabled]}>
            <Text style={styles.startLabel}>
              {starting ? "Starting…" : hasDraft ? "Resume Quiz" : closed
                ? "Not available" : quiz.isPremium ? "Start Premium Quiz" : "Start Quiz"}
            </Text>
            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
          </View>
        </Pressable>
        {notice ? (
          <Text style={styles.footerHint}>Mock Test · {notice}</Text>
        ) : null}
        {quiz.isPremium || quiz.courseId ? (
          <Text style={styles.footerHint}>
            {quiz.isPremium
              ? "Requires an active subscription"
              : "Included with the linked course — buy the course to unlock"}
          </Text>
        ) : null}
      </View>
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
  heroCard: {
    backgroundColor: Colors.background,
    borderRadius: 18,
    padding: 16,
    gap: 10,
  },
  categoryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  categoryChip: {
    backgroundColor: Colors.chipBackground,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  categoryText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 11.5,
    color: Colors.primaryDark,
  },
  premiumChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 8,
  },
  premiumText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 10.5,
    color: "#B45309",
  },
  title: {
    fontFamily: "Raleway_700Bold",
    fontSize: 21,
    lineHeight: 27,
    color: Colors.textPrimary,
  },
  description: {
    fontFamily: "Nunito_400Regular",
    fontSize: 14,
    lineHeight: 21,
    color: Colors.textMuted,
  },
  metaGrid: {
    flexDirection: "row",
    gap: 10,
  },
  metaCard: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: 15,
    alignItems: "center",
    paddingVertical: 13,
    gap: 4,
  },
  metaValue: {
    fontFamily: "Raleway_700Bold",
    fontSize: 15,
    color: Colors.textPrimary,
  },
  metaLabel: {
    fontFamily: "Nunito_400Regular",
    fontSize: 10.5,
    color: Colors.textMuted,
  },
  sectionHeader: {
    marginTop: 6,
    gap: 2,
  },
  sectionTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 16.5,
    color: Colors.textPrimary,
  },
  sectionHint: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: Colors.textMuted,
  },
  questionPreview: {
    flexDirection: "row",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 15,
    padding: 14,
    alignItems: "flex-start",
  },
  questionNumberWrap: {
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  questionNumber: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12.5,
    color: Colors.primaryDark,
  },
  questionText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13.5,
    lineHeight: 19,
    color: Colors.textPrimary,
  },
  optionsHint: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
    marginTop: 4,
  },
  footer: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 24,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    gap: 8,
  },
  startButton: {
    flexDirection: "row",
    height: 54,
    borderRadius: 17,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    shadowColor: Colors.primary,
    shadowOpacity: 0.35,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  startDisabled: {
    opacity: 0.6,
  },
  startLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 16,
    color: Colors.textOnPrimary,
  },
  footerHint: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
    textAlign: "center",
  },
});
