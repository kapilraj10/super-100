import { Colors } from "@constants/Colors";
import React, { useCallback, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { MyAnalytics, fetchMyAnalytics } from "@utils/api";

const BAR_MAX_HEIGHT = 72;

function weekLabel(dateKey: string): string {
  const d = new Date(`${dateKey}T00:00:00Z`);
  return d.toLocaleDateString(undefined, { weekday: "narrow" });
}

function formatHours(hours: number): string {
  return `${hours.toFixed(1)}`;
}

export default function StudyAnalytics() {
  const [analytics, setAnalytics] = useState<MyAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [expandedCourse, setExpandedCourse] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setAnalytics(await fetchMyAnalytics());
    } catch {
      // keep whatever we already have
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
      return undefined;
    }, [load])
  );

  const dailyMins = (analytics?.daily ?? []).map((d) => ({
    date: d.date,
    videoMin: Math.round(d.videoSeconds / 60),
    quizMin: Math.round(d.quizSeconds / 60),
    totalMin: Math.round((d.videoSeconds + d.quizSeconds) / 60),
  }));
  const maxDaily = Math.max(
    1,
    ...dailyMins.map((d) => d.totalMin),
  );

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleBlock}>
          <Text style={styles.title}>Study Analytics</Text>
          <Text style={styles.subtitle}>Kati ghanta padyo — video + MCQ</Text>
        </View>
        <Pressable
          style={styles.refreshBtn}
          onPress={() => void load()}
          disabled={loading}
        >
          <Ionicons
            name="refresh"
            size={16}
            color={Colors.primaryDark}
            style={loading ? styles.spinning : undefined}
          />
        </Pressable>
      </View>

      {loading && !analytics ? (
        <Text style={styles.emptyText}>Loading analytics…</Text>
      ) : !analytics ? (
        <Text style={styles.emptyText}>
          No study data yet — start watching lessons or taking quizzes.
        </Text>
      ) : (
        <>
          <View style={styles.statRow}>
            <View style={styles.statBlock}>
              <Text style={styles.statValue}>
                {formatHours(analytics.totals.totalHours)}
              </Text>
              <Text style={styles.statLabel}>Total hours</Text>
            </View>
            <View style={styles.statBlock}>
              <Text style={styles.statValue}>
                {formatHours(analytics.totals.videoHours)}
              </Text>
              <Text style={styles.statLabel}>Video</Text>
            </View>
            <View style={styles.statBlock}>
              <Text style={styles.statValue}>
                {formatHours(analytics.totals.quizHours)}
              </Text>
              <Text style={styles.statLabel}>MCQ</Text>
            </View>
            <View style={styles.statBlock}>
              <View style={styles.flameRow}>
                <Ionicons name="flame" size={12} color="#F59E0B" />
                <Text style={styles.statValue}>{analytics.streakDays}</Text>
              </View>
              <Text style={styles.statLabel}>Day streak</Text>
            </View>
          </View>

          {dailyMins.length > 0 ? (
            <View style={styles.chartWrap}>
              <Text style={styles.chartTitle}>Last 7 days</Text>
              <View style={styles.chartRow}>
                {dailyMins.map((day) => {
                  const total = day.totalMin;
                  const videoH = Math.round(
                    (day.videoMin / maxDaily) * BAR_MAX_HEIGHT,
                  );
                  const quizH = Math.round(
                    (day.quizMin / maxDaily) * BAR_MAX_HEIGHT,
                  );
                  return (
                    <View key={day.date} style={styles.dayCol}>
                      <View style={styles.barSlot}>
                        {total > 0 ? (
                          <View
                            style={[
                              styles.barStack,
                              { height: Math.max(4, videoH + quizH) },
                            ]}
                          >
                            {quizH > 0 ? (
                              <View
                                style={[styles.barQuiz, { height: quizH }]}
                              />
                            ) : null}
                            {videoH > 0 ? (
                              <View
                                style={[styles.barVideo, { height: videoH }]}
                              />
                            ) : null}
                          </View>
                        ) : (
                          <View style={styles.barEmpty} />
                        )}
                      </View>
                      <Text style={styles.dayLabel}>
                        {weekLabel(day.date)}
                      </Text>
                    </View>
                  );
                })}
              </View>
              <View style={styles.legendRow}>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, styles.legendVideo]} />
                  <Text style={styles.legendText}>Video</Text>
                </View>
                <View style={styles.legendItem}>
                  <View style={[styles.legendDot, styles.legendQuiz]} />
                  <Text style={styles.legendText}>MCQ</Text>
                </View>
              </View>
            </View>
          ) : null}

          <View style={styles.metaRow}>
            <View style={styles.metaItem}>
              <Text style={styles.metaValue}>
                {analytics.counts.lecturesCompleted}
              </Text>
              <Text style={styles.metaLabel}>Lectures done</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaValue}>
                {analytics.counts.quizzesTaken}
              </Text>
              <Text style={styles.metaLabel}>Quizzes taken</Text>
            </View>
            <View style={styles.metaItem}>
              <Text style={styles.metaValue}>
                {Math.round(analytics.quiz.averagePercentage)}%
              </Text>
              <Text style={styles.metaLabel}>Avg. score</Text>
            </View>
          </View>

          <View style={styles.divider} />

          <Text style={styles.sectionLabel}>Quiz performance</Text>
          {(analytics.quizByType ?? []).length === 0 ? (
            <Text style={styles.emptyText}>
              No completed quizzes yet — take a quiz to see your results here.
            </Text>
          ) : (
            <View style={styles.typeList}>
              {(analytics.quizByType ?? []).map((row) => (
                <View key={row.type} style={styles.typeRow}>
                  <View style={styles.typeChip}>
                    <Text style={styles.typeChipText}>{row.type}</Text>
                  </View>
                  <Text style={styles.typeMeta}>
                    {row.attempts} attempt{row.attempts === 1 ? "" : "s"}
                  </Text>
                  <View style={{ flex: 1 }} />
                  <Text style={styles.typeAvg}>avg {row.averagePercentage}%</Text>
                  <Text style={styles.typeBest}>best {row.bestPercentage}%</Text>
                </View>
              ))}
            </View>
          )}

          <View style={styles.divider} />

          <View style={styles.headerRow}>
            <Text style={styles.sectionLabel}>Course study</Text>
            <Ionicons name="book-outline" size={13} color={Colors.textMuted} />
          </View>
          <Text style={styles.subtitle}>
            Kati padyo — hours watched per course
          </Text>
          {(analytics.courseStudy ?? []).length === 0 ? (
            <Text style={styles.emptyText}>
              No course study yet — start a course to track your progress.
            </Text>
          ) : (
            <View style={styles.courseList}>
              {(analytics.courseStudy ?? []).map((course) => {
                const expanded = expandedCourse === course.courseId;
                return (
                  <Pressable
                    key={course.courseId}
                    style={styles.courseRow}
                    onPress={() =>
                      setExpandedCourse(expanded ? null : course.courseId)
                    }
                  >
                    <View style={styles.courseTop}>
                      <Text
                        style={styles.courseName}
                        numberOfLines={1}
                      >
                        {course.courseName}
                      </Text>
                      <Text style={styles.courseHours}>
                        {course.watchedHours}h
                      </Text>
                    </View>
                    <View style={styles.courseBar}>
                      <View
                        style={[
                          styles.courseFill,
                          { width: `${course.percentage}%` },
                        ]}
                      />
                    </View>
                    <View style={styles.courseBottom}>
                      <Text style={styles.courseMeta}>
                        {course.lecturesCompleted}/{course.totalLectures}{" "}
                        lectures · {course.percentage}%
                      </Text>
                      {expanded ? (
                        <Text style={styles.courseDetail}>
                          Total time watched:{" "}
                          {course.watchedHours >= 1
                            ? `${course.watchedHours} hours`
                            : `${Math.round(
                                (course.watchedSeconds / 60) * 10,
                              ) / 10} minutes`}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: Colors.background,
    borderRadius: 18,
    padding: 14,
    gap: 12,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  titleBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: "Raleway_700Bold",
    fontSize: 15,
    color: Colors.textPrimary,
  },
  subtitle: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  refreshBtn: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  spinning: {
    opacity: 0.4,
  },
  emptyText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    color: Colors.textMuted,
    textAlign: "center",
    paddingVertical: 14,
  },
  statRow: {
    flexDirection: "row",
    gap: 8,
  },
  statBlock: {
    flex: 1,
    alignItems: "center",
    gap: 3,
    backgroundColor: Colors.softBackground,
    borderRadius: 13,
    paddingVertical: 11,
  },
  statValue: {
    fontFamily: "Raleway_700Bold",
    fontSize: 16.5,
    color: Colors.primaryDark,
  },
  statLabel: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 10,
    color: Colors.textMuted,
  },
  flameRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  chartWrap: {
    gap: 8,
  },
  chartTitle: {
    fontFamily: "Nunito_700Bold",
    fontSize: 11.5,
    letterSpacing: 1,
    textTransform: "uppercase",
    color: Colors.textMuted,
  },
  chartRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    height: BAR_MAX_HEIGHT + 22,
  },
  dayCol: {
    flex: 1,
    alignItems: "center",
    gap: 5,
  },
  barSlot: {
    height: BAR_MAX_HEIGHT,
    justifyContent: "flex-end",
  },
  barStack: {
    width: 14,
    borderRadius: 4,
    overflow: "hidden",
    backgroundColor: Colors.chipBackground,
    justifyContent: "flex-end",
  },
  barVideo: {
    width: "100%",
    backgroundColor: Colors.primary,
  },
  barQuiz: {
    width: "100%",
    backgroundColor: "#7FB7FF",
  },
  barEmpty: {
    width: 14,
    height: 4,
    borderRadius: 3,
    backgroundColor: Colors.chipBackground,
  },
  dayLabel: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 10,
    color: Colors.textMuted,
  },
  legendRow: {
    flexDirection: "row",
    gap: 14,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  legendDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendVideo: {
    backgroundColor: Colors.primary,
  },
  legendQuiz: {
    backgroundColor: "#7FB7FF",
  },
  legendText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 11,
    color: Colors.textMuted,
  },
  metaRow: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: "#F0F5FB",
    paddingTop: 10,
  },
  metaItem: {
    flex: 1,
    alignItems: "center",
    gap: 2,
  },
  metaValue: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.textPrimary,
  },
  metaLabel: {
    fontFamily: "Nunito_400Regular",
    fontSize: 10,
    color: Colors.textMuted,
  },
  divider: {
    height: 1,
    backgroundColor: "#F0F5FB",
    marginVertical: 2,
  },
  sectionLabel: {
    fontFamily: "Raleway_700Bold",
    fontSize: 13,
    color: Colors.textPrimary,
  },
  typeList: {
    gap: 7,
  },
  typeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.softBackground,
    borderRadius: 11,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  typeChip: {
    backgroundColor: Colors.chipBackground,
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  typeChipText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 10.5,
    color: Colors.primaryDark,
  },
  typeMeta: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  typeAvg: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12,
    color: Colors.textMuted,
  },
  typeBest: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12,
    color: "#1D7A46",
  },
  courseList: {
    gap: 8,
  },
  courseRow: {
    backgroundColor: Colors.softBackground,
    borderRadius: 12,
    padding: 10,
    gap: 6,
  },
  courseTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  courseName: {
    flex: 1,
    fontFamily: "Nunito_700Bold",
    fontSize: 12.5,
    color: Colors.textPrimary,
  },
  courseHours: {
    fontFamily: "Raleway_700Bold",
    fontSize: 13,
    color: Colors.primaryDark,
  },
  courseBar: {
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.chipBackground,
    overflow: "hidden",
  },
  courseFill: {
    height: "100%",
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  courseBottom: {
    gap: 2,
  },
  courseMeta: {
    fontFamily: "Nunito_500Medium",
    fontSize: 10.5,
    color: Colors.textMuted,
  },
  courseDetail: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11,
    color: Colors.textMuted,
  },
});