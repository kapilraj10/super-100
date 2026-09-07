import { Colors } from "@constants/Colors";
import React, { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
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

  const load = useCallback(async () => {
    try {
      setAnalytics(await fetchMyAnalytics());
    } catch {
      // keep whatever we already have
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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
});