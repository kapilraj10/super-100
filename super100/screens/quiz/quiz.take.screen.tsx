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
  AppState,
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
import ScreenHeader from "@components/common/screen.header";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "@hooks/useAuth";
import { readQuizDraft, saveQuizDraft } from "@utils/quizDraft";

import {
  ApiError,
  AttemptAnswerPayload,
  AttemptQuizPayload,
  QuizQuestion,
  startAttempt,
  submitAttempt,
} from "@utils/api";

function attemptError(error: unknown, fallback: string) {
  if (error instanceof ApiError && error.status === 401) return "Your session expired. Sign in again to return to your quiz.";
  return error instanceof ApiError && error.status < 500 ? error.message : fallback;
}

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

  const { user, status } = useAuth();
  const draftKey = user && id ? `quiz-draft:${user._id}:${id}` : "";
  const [phase, setPhase] = useState<Phase>("loading");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [startRetry, setStartRetry] = useState(0);

  const [session, setSession] = useState<{ key: string; attemptId: string; deadline: number; quiz: AttemptQuizPayload }>();
  const activeSession = session?.key === draftKey ? session : undefined;
  const attemptId = activeSession?.attemptId;
  const quiz = activeSession?.quiz;
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [current, setCurrent] = useState(0);
  const [selections, setSelections] = useState<Record<number, number>>({});
  const selectedRef = useRef<Record<number, number>>({});
  const [showNavSheet, setShowNavSheet] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submittedRef = useRef(false);
  const autoSubmittedRef = useRef(false);
  const confirming = useRef(false);
  const pendingStart = useRef<{ key: string; promise: Promise<{
    draft: Awaited<ReturnType<typeof readQuizDraft>>;
    result: Awaited<ReturnType<typeof startAttempt>>;
  }> } | undefined>(undefined);

  useEffect(() => {
    if (status === "unauthenticated") {
      setErrorMessage("Your session expired. Sign in again to return to your quiz.");
      setPhase("error");
      return;
    }
    if (!id || !draftKey) return;
    const key = `${draftKey}:${startRetry}`;
    let cancelled = false;
    setPhase("loading");
    if (pendingStart.current?.key !== key) {
      pendingStart.current = {
        key,
        promise: readQuizDraft(draftKey).then(async (draft) => ({
          draft, result: await startAttempt(id, draft?.attemptId),
        })),
      };
    }
    void pendingStart.current.promise.then(({ draft, result }) => {
      if (cancelled) return;
      if ("completedAttemptId" in result) {
        void saveQuizDraft(draftKey, null);
        router.replace({ pathname: "/(routes)/quiz-result/[id]", params: { id: result.completedAttemptId } });
        return;
      }
      const { attempt, quiz: loadedQuiz } = result;
      const remaining = attempt.timeRemaining ?? loadedQuiz.durationMinutes * 60;
      const restored = draft?.attemptId === attempt.attemptId ? draft.answers : {};
      if (draft && draft.attemptId !== attempt.attemptId) {
        Alert.alert("New attempt", "Your previous attempt ended. A new attempt has started.");
      }
      selectedRef.current = restored;
      void saveQuizDraft(draftKey, { attemptId: attempt.attemptId, answers: restored });
      setSelections(restored);
      setCurrent(0);
      setSecondsLeft(remaining);
      submittedRef.current = false;
      autoSubmittedRef.current = false;
      setSession({ key: draftKey, attemptId: attempt.attemptId, deadline: Date.now() + remaining * 1000, quiz: loadedQuiz });
      setPhase("active");
    }, (err: unknown) => {
      if (cancelled) return;
      setErrorMessage(attemptError(err, "Could not start the quiz. Check your connection and retry."));
      setPhase("error");
    });
    return () => { cancelled = true; };
  }, [id, draftKey, status, startRetry, router]);

  const questions: QuizQuestion[] = useMemo(() => quiz?.questions ?? [], [quiz]);
  const select = (index: number) => {
    if (!activeSession || Date.now() >= activeSession.deadline || submittedRef.current) return;
    const next = { ...selectedRef.current, [current]: index };
    selectedRef.current = next;
    setSelections(next);
    void saveQuizDraft(draftKey, { attemptId: activeSession.attemptId, answers: next });
  };

  const submit = useCallback(async (auto = false) => {
    if (!attemptId || submittedRef.current || (!auto && confirming.current)) return;
    if (!auto && secondsLeft > 0) {
      confirming.current = true;
      const answered = Object.keys(selectedRef.current).length;
      const confirmed = await new Promise<boolean>((resolve) => {
        Alert.alert("Submit quiz?", `You have answered ${answered} of ${questions.length} questions.`, [
          { text: "Keep Solving", style: "cancel", onPress: () => resolve(false) },
          { text: "Submit", style: "destructive", onPress: () => resolve(true) },
        ], { cancelable: true, onDismiss: () => resolve(false) });
      });
      confirming.current = false;
      if (!confirmed || submittedRef.current) return;
    }

    submittedRef.current = true;
    setSubmitting(true);
    try {
      const answers: AttemptAnswerPayload[] = Object.entries(selectedRef.current).map(([index, selectedIndex]) => ({
        questionIndex: Number(index),
        selectedIndex,
      }));
      const result = await submitAttempt(attemptId, answers);
      await saveQuizDraft(draftKey, null);
      router.replace({ pathname: "/(routes)/quiz-result/[id]", params: { id: result._id } });
    } catch (err) {
      submittedRef.current = false;
      setSubmitting(false);
      Alert.alert("Submission failed", attemptError(err, "Couldn’t confirm submission. Check your connection and retry."));
    }
  }, [attemptId, draftKey, questions.length, router, secondsLeft]);

  useEffect(() => {
    if (!activeSession) return;
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((activeSession.deadline - Date.now()) / 1000)));
    const interval = setInterval(tick, 1000);
    const listener = AppState.addEventListener("change", tick);
    tick();
    return () => {
      clearInterval(interval);
      listener.remove();
    };
  }, [activeSession]);

  useEffect(() => {
    if (!activeSession || secondsLeft !== 0 || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    void submit(true);
  }, [activeSession, secondsLeft, submit]);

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
        <ScreenHeader title="Quiz" onBack={() => router.back()} />
        <ErrorState
          message={errorMessage ?? "Could not start this quiz."}
          onRetry={status === "authenticated" ? () => setStartRetry((retry) => retry + 1) : undefined}
        />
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
            Alert.alert("Leave Quiz?", "The timer will continue running.", [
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
                onPress={() => select(index)}
                disabled={secondsLeft === 0 || submitting}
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

        {current < questions.length - 1 && secondsLeft > 0 ? (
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
