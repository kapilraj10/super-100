import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Image } from "expo-image";
import { useRouter } from "expo-router";
import { useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import {
  ApiError,
  AttemptAnswerPayload,
  AttemptQuizPayload,
  QuizQuestion,
  startAttempt,
  submitAttempt,
} from "@utils/api";

type Phase = "loading" | "error" | "active";

function formatClock(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(
    2,
    "0",
  )}`;
}

export default function QuizTakeScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [phase, setPhase] = useState<Phase>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const [attemptId, setAttemptId] = useState<string>("");
  const [quiz, setQuiz] = useState<AttemptQuizPayload | null>(null);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [current, setCurrent] = useState(0);
  const [selections, setSelections] = useState<Record<number, number>>({});
  const [showNavSheet, setShowNavSheet] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);

  // load the quiz + create/resume the server-side attempt
  useEffect(() => {
    let cancelled = false;
    async function begin() {
      if (!id) return;
      setPhase("loading");
      try {
        const result = await startAttempt(id);
        if (cancelled) return;
        setAttemptId(result.attempt.attemptId);
        setQuiz(result.quiz);
        const duration = Math.max(result.quiz.durationMinutes * 60, 60);
        setDurationSeconds(duration);
        // resumed attempts restart the clock — simple and predictable
        setSecondsLeft(duration);
        setPhase("active");
      } catch (err) {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : "Could not start this quiz.";
        setErrorMessage(message);
        setPhase("error");
      }
    }
    void begin();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const questions: QuizQuestion[] = useMemo(
    () => quiz?.questions ?? [],
    [quiz],
  );

  const submit = useCallback(
    async (auto = false) => {
      if (!attemptId || submittedRef.current) return;

      if (!auto) {
        const answered = Object.keys(selections).length;
        const remaining = questions.length - answered;
        const confirmMessage =
          `You have answered ${answered} of ${questions.length} question${
            questions.length === 1 ? "" : "s"
          }.` +
          (remaining > 0
            ? " Unanswered questions will be marked as skipped."
            : "");
        const confirmed = await new Promise<boolean>((resolve) => {
          Alert.alert("Submit quiz?", confirmMessage, [
            { text: "Keep Solving", style: "cancel", onPress: () => resolve(false) },
            {
              text: "Submit",
              style: "destructive",
              onPress: () => resolve(true),
            },
          ]);
        });
        if (!confirmed) return;
      }

      submittedRef.current = true;
      setSubmitting(true);
      try {
        const answers: AttemptAnswerPayload[] = questions.map((_, index) => ({
          questionIndex: index,
          selectedIndex: selections[index] ?? null,
        }));
        const timeTaken = durationSeconds - secondsLeft;
        const result = await submitAttempt(attemptId, answers, timeTaken);
        router.replace({
          pathname: "/(routes)/quiz-result/[id]",
          params: { id: result._id },
        });
      } catch (err) {
        submittedRef.current = false;
        setSubmitting(false);
        // keep specific server messages (e.g. "already submitted"); anything
        // else is most likely a network problem
        const message =
          err instanceof ApiError && err.status < 500
            ? err.message
            : "Couldn't submit your quiz. Check your connection and try again.";
        Alert.alert("Submission failed", message, [{ text: "OK" }]);
      }
    },
    [
      attemptId,
      durationSeconds,
      questions,
      router,
      selections,
      secondsLeft,
    ],
  );

  // keep the latest submit so the timer never fires a stale closure
  // (which would send the answers as they were when the quiz started)
  const submitRef = useRef(submit);
  useEffect(() => {
    submitRef.current = submit;
  }, [submit]);

  // countdown timer
  useEffect(() => {
    if (phase !== "active") return;
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [phase]);

  // auto-submit once time runs out (outside the state updater, with fresh answers)
  useEffect(() => {
    if (phase === "active" && secondsLeft === 0 && durationSeconds > 0) {
      void submitRef.current(true);
    }
  }, [phase, secondsLeft, durationSeconds]);

  const answeredCount = Object.keys(selections).length;

  if (phase === "loading") {
    return (
      <View style={styles.screen}>
        <LoadingView label="Setting up your quiz..." />
      </View>
    );
  }

  if (phase === "error") {
    return (
      <View style={[styles.screen, styles.centerScreen]}>
        <ErrorState message={errorMessage ?? "Could not start this quiz."} />
      </View>
    );
  }

  if (!quiz || questions.length === 0) {
    return (
      <View style={[styles.screen, styles.centerScreen]}>
        <EmptyState emoji="🧩" title="This quiz has no questions" />
      </View>
    );
  }

  const question = questions[current];
  const lowTime = secondsLeft <= 30;

  return (
    <View style={styles.screen}>
      {/* top bar */}
      <View style={[styles.topBar, { paddingTop: insets.top + 10 }]}>
        <Pressable
          onPress={() =>
            Alert.alert("Leave Quiz?", "Your progress in this attempt will be lost.", [
              { text: "Stay", style: "cancel" },
              {
                text: "Leave",
                style: "destructive",
                onPress: () => router.back(),
              },
            ])
          }
          hitSlop={8}
          style={styles.closeButton}
        >
          <Ionicons name="close" size={22} color={Colors.textPrimary} />
        </Pressable>

        <View style={styles.timerWrap}>
          <Ionicons
            name="timer-outline"
            size={16}
            color={lowTime ? "#D93025" : Colors.primaryDark}
          />
          <Text
            allowFontScaling={false}
            style={[styles.timerText, lowTime && styles.timerLow]}
          >
            {formatClock(secondsLeft)}
          </Text>
        </View>

        <Pressable
          onPress={() => setShowNavSheet(true)}
          hitSlop={8}
          style={styles.navButton}
        >
          <Ionicons name="grid-outline" size={19} color={Colors.textPrimary} />
        </Pressable>
      </View>

      {/* progress */}
      <View style={styles.progressWrap}>
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${((current + 1) / questions.length) * 100}%` },
            ]}
          />
        </View>
        <Text allowFontScaling={false} style={styles.progressText}>
          {current + 1} of {questions.length}
        </Text>
      </View>

      {/* question */}
      <ScrollView contentContainerStyle={styles.questionArea} showsVerticalScrollIndicator={false}>
        {question.questionText ? (
          <Text style={styles.questionText}>{question.questionText}</Text>
        ) : null}
        {question.image ? (
          <Image
            source={{ uri: question.image }}
            style={styles.questionImage}
            contentFit="contain"
          />
        ) : null}
        <View style={styles.optionsWrap}>
          {question.options.map((option, index) => {
            const selected = selections[current] === index;
            return (
              <Pressable
                key={`${current}-${index}`}
                onPress={() =>
                  setSelections((prev) => ({ ...prev, [current]: index }))
                }
                style={[styles.option, selected && styles.optionSelected]}
              >
                <View
                  style={[
                    styles.optionBadge,
                    selected && styles.optionBadgeSelected,
                  ]}
                >
                  <Text
                    style={[
                      styles.optionBadgeText,
                      selected && styles.optionBadgeTextSelected,
                    ]}
                  >
                    {String.fromCharCode(65 + index)}
                  </Text>
                </View>
                <View style={styles.optionBody}>
                  {option ? (
                    <Text
                      style={[
                        styles.optionText,
                        selected && styles.optionTextSelected,
                      ]}
                    >
                      {option}
                    </Text>
                  ) : null}
                  {question.optionImages?.[index] ? (
                    <Image
                      source={{ uri: question.optionImages[index] }}
                      style={styles.optionImage}
                      contentFit="contain"
                      contentPosition="left"
                    />
                  ) : null}
                </View>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* bottom bar */}
      <View style={[styles.bottomBar, { paddingBottom: insets.bottom + 14 }]}>
        <Pressable
          onPress={() => setCurrent((c) => Math.max(c - 1, 0))}
          disabled={current === 0}
          style={[styles.navArrow, current === 0 && styles.navArrowDisabled]}
        >
          <Ionicons name="chevron-back" size={20} color={Colors.textPrimary} />
        </Pressable>

        <View style={styles.answeredPill}>
          <Text style={styles.answeredText}>
            {answeredCount}/{questions.length} answered
          </Text>
        </View>

        {current < questions.length - 1 ? (
          <Pressable
            onPress={() => setCurrent((c) => Math.min(c + 1, questions.length - 1))}
            style={styles.nextButton}
          >
            <Text style={styles.nextLabel}>Next</Text>
            <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
          </Pressable>
        ) : (
          <Pressable
            onPress={() => void submit(false)}
            disabled={submitting}
            style={[styles.submitButton, submitting && styles.startDisabled]}
          >
            <Text style={styles.submitLabel}>Submit</Text>
          </Pressable>
        )}
      </View>

      {/* question navigator sheet */}
      <Modal visible={showNavSheet} transparent animationType="slide">
        <Pressable style={styles.sheetBackdrop} onPress={() => setShowNavSheet(false)}>
          <Pressable
            style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}
            onPress={() => undefined}
          >
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Jump to Question</Text>
            <ScrollView contentContainerStyle={styles.grid}>
              {questions.map((_, index) => {
                const answered = selections[index] !== undefined;
                const isCurrent = index === current;
                return (
                  <Pressable
                    key={index}
                    onPress={() => {
                      setCurrent(index);
                      setShowNavSheet(false);
                    }}
                    style={[
                      styles.gridItem,
                      answered && styles.gridItemAnswered,
                      isCurrent && styles.gridItemCurrent,
                    ]}
                  >
                    <Text
                      style={[
                        styles.gridItemText,
                        answered && styles.gridItemTextAnswered,
                      ]}
                    >
                      {index + 1}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
            <PrimaryButton
              label="Submit Quiz"
              loading={submitting}
              onPress={() => {
                setShowNavSheet(false);
                void submit(false);
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  centerScreen: {
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  closeButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  navButton: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  timerWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: Colors.background,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  timerText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 15,
    color: Colors.primaryDark,
    minWidth: 46,
    textAlign: "center",
  },
  timerLow: {
    color: "#D93025",
  },
  progressWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 16,
    marginBottom: 6,
  },
  progressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: "#E2ECF7",
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  progressText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12,
    color: Colors.textMuted,
  },
  questionArea: {
    flexGrow: 1,
    padding: 16,
    gap: 18,
  },
  questionText: {
    fontFamily: "Raleway_700Bold",
    fontSize: 18.5,
    lineHeight: 26,
    color: Colors.textPrimary,
  },
  questionImage: {
    width: "100%",
    height: 220,
    borderRadius: 12,
    backgroundColor: "#FFFFFF",
  },
  optionsWrap: {
    gap: 11,
  },
  optionBody: {
    flex: 1,
    gap: 8,
  },
  optionImage: {
    width: "100%",
    height: 120,
    borderRadius: 8,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 15,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: 14,
  },
  optionSelected: {
    borderColor: Colors.primary,
    backgroundColor: "#F0F7FF",
  },
  optionBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  optionBadgeSelected: {
    backgroundColor: Colors.primary,
  },
  optionBadgeText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: Colors.primaryDark,
  },
  optionBadgeTextSelected: {
    color: "#FFFFFF",
  },
  optionText: {
    flex: 1,
    fontFamily: "Nunito_600SemiBold",
    fontSize: 14,
    lineHeight: 20,
    color: Colors.textPrimary,
  },
  optionTextSelected: {
    color: Colors.primaryDeep,
  },
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
  navArrow: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  navArrowDisabled: {
    opacity: 0.35,
  },
  answeredPill: {
    flex: 1,
    alignItems: "center",
  },
  answeredText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  nextButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: Colors.primary,
    height: 42,
    borderRadius: 13,
    paddingHorizontal: 18,
  },
  nextLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: "#FFFFFF",
  },
  submitButton: {
    backgroundColor: Colors.primaryDark,
    height: 42,
    borderRadius: 13,
    paddingHorizontal: 22,
    alignItems: "center",
    justifyContent: "center",
  },
  submitLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: "#FFFFFF",
  },
  startDisabled: {
    opacity: 0.6,
  },
  sheetBackdrop: {
    flex: 1,
    backgroundColor: "rgba(11,31,58,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: 10,
    paddingHorizontal: 18,
    maxHeight: "80%",
  },
  sheetHandle: {
    alignSelf: "center",
    width: 44,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: Colors.border,
    marginBottom: 14,
  },
  sheetTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 17,
    color: Colors.textPrimary,
    textAlign: "center",
    marginBottom: 14,
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    paddingBottom: 18,
  },
  gridItem: {
    width: 44,
    height: 44,
    borderRadius: 13,
    backgroundColor: Colors.chipBackground,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  gridItemAnswered: {
    backgroundColor: "#EEF8FE",
    borderColor: Colors.primary,
  },
  gridItemCurrent: {
    borderColor: Colors.primaryDeep,
    borderWidth: 2,
  },
  gridItemText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.textMuted,
  },
  gridItemTextAnswered: {
    color: Colors.primaryDark,
  },
});
