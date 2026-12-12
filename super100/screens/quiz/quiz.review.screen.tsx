import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import { Colors } from "@constants/Colors";
import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import ScreenHeader from "@components/common/screen.header";
import { AttemptDetail, fetchAttempt } from "@utils/api";

export default function QuizReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const [attempt, setAttempt] = useState<AttemptDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!id) return;
    setError(null);
    try {
      const data = await fetchAttempt(id);
      setAttempt(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load the review.",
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
        <ScreenHeader title="Review" onBack={() => router.back()} />
        <LoadingView label="Loading answers..." />
      </View>
    );
  }

  if (error || !attempt) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Review" onBack={() => router.back()} />
        <ErrorState message={error ?? "Review not available."} onRetry={() => void load()} />
      </View>
    );
  }

  if (!attempt.review || attempt.review.length === 0) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Review" onBack={() => router.back()} />
        <EmptyState
          emoji="🔍"
          title="Review unavailable"
          message={attempt.reviewUnavailable ? "The quiz questions have changed since your submission." : "Submit the quiz first to see the answer review."}
        />
      </View>
    );
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Answer Review"
        subtitle={`${attempt.quiz.title} · ${attempt.percentage}%`}
        onBack={() => router.back()}
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {attempt.review.map((item) => {
          const statusIcon = item.isCorrect
            ? "checkmark-circle"
            : item.selectedIndex === null
              ? "remove-circle-outline"
              : "close-circle";
          const statusColor = item.isCorrect
            ? "#1D7A46"
            : item.selectedIndex === null
              ? "#B45309"
              : "#D93025";

          return (
            <View key={item.questionIndex} style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.questionNumber}>Q{item.questionIndex + 1}</Text>
                <Ionicons name={statusIcon} size={20} color={statusColor} />
              </View>

              {item.questionText ? (
                <Text style={styles.questionText}>{item.questionText}</Text>
              ) : null}
              {item.image ? (
                <Image
                  source={{ uri: item.image }}
                  style={styles.questionImage}
                  contentFit="contain"
                />
              ) : null}

              <View style={styles.optionsWrap}>
                {item.options.map((option, index) => {
                  const isCorrectOption = index === item.correctIndex;
                  const isSelected = index === item.selectedIndex;
                  return (
                    <View
                      key={index}
                      style={[
                        styles.option,
                        isCorrectOption && styles.optionCorrect,
                        isSelected && !isCorrectOption && styles.optionWrong,
                      ]}
                    >
                      <View style={styles.optionLeft}>
                        {isSelected && !isCorrectOption ? (
                          <Ionicons name="close-circle" size={16} color="#D93025" />
                        ) : null}
                        {isCorrectOption ? (
                          <Ionicons name="checkmark-circle" size={16} color="#1D7A46" />
                        ) : null}
                        {!isSelected && !isCorrectOption ? (
                          <View style={{ width: 16 }} />
                        ) : null}
                        <Text
                          style={[
                            styles.optionLetter,
                            (isSelected || isCorrectOption) &&
                              styles.optionLetterHighlight,
                          ]}
                        >
                          {String.fromCharCode(65 + index)}
                        </Text>
                        <View style={styles.optionBody}>
                          {option ? (
                            <Text
                              style={[
                                styles.optionText,
                                (isSelected || isCorrectOption) &&
                                  styles.optionTextHighlight,
                              ]}
                            >
                              {option}
                            </Text>
                          ) : null}
                          {item.optionImages?.[index] ? (
                            <Image
                              source={{ uri: item.optionImages[index] }}
                              style={styles.optionImage}
                              contentFit="contain"
                              contentPosition="left"
                            />
                          ) : null}
                        </View>
                      </View>
                      {isSelected && !isCorrectOption ? (
                        <Text style={styles.tagWrong}>Your pick</Text>
                      ) : null}
                    </View>
                  );
                })}
              </View>

              {item.explanation ? (
                <View style={styles.explanationBox}>
                  <Text style={styles.explanationLabel}>Explanation</Text>
                  <Text style={styles.explanationText}>{item.explanation}</Text>
                </View>
              ) : null}
            </View>
          );
        })}
        <View style={{ height: 24 }} />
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
  card: {
    backgroundColor: Colors.background,
    borderRadius: 18,
    padding: 15,
    gap: 11,
  },
  cardHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  questionNumber: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12.5,
    color: Colors.primaryDark,
    backgroundColor: Colors.chipBackground,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
    overflow: "hidden",
  },
  questionText: {
    fontFamily: "Raleway_700Bold",
    fontSize: 15.5,
    lineHeight: 22,
    color: Colors.textPrimary,
  },
  questionImage: {
    width: "100%",
    height: 180,
    borderRadius: 10,
    backgroundColor: "#FFFFFF",
  },
  optionsWrap: {
    gap: 8,
  },
  optionBody: {
    flexShrink: 1,
    flexGrow: 1,
    gap: 6,
  },
  optionImage: {
    width: "100%",
    height: 90,
    borderRadius: 6,
  },
  option: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  optionCorrect: {
    borderColor: "#1D7A46",
    backgroundColor: "#F2FBF5",
  },
  optionWrong: {
    borderColor: "#D93025",
    backgroundColor: "#FEF4F3",
  },
  optionLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flexShrink: 1,
  },
  optionLetter: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  optionLetterHighlight: {
    color: Colors.textPrimary,
  },
  optionText: {
    flexShrink: 1,
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textPrimary,
  },
  optionTextHighlight: {
    color: Colors.primaryDeep,
  },
  tagWrong: {
    fontFamily: "Nunito_700Bold",
    fontSize: 10,
    color: "#D93025",
  },
  explanationBox: {
    backgroundColor: Colors.chipBackground,
    borderRadius: 12,
    padding: 11,
    gap: 4,
  },
  explanationLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 11,
    color: Colors.primaryDark,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  explanationText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textMuted,
  },
});
