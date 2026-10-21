import ScreenHeader from "@components/common/screen.header";
import { ErrorState, LoadingView } from "@components/common/states";
import { Colors } from "@constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  AttemptHistoryItem,
  DashboardStats,
  EnrolledCourse,
  MyAnalytics,
  fetchDashboard,
  fetchMyAnalytics,
  fetchMyAttempts,
  fetchMyCourses,
} from "@utils/api";
import { getWeeklyGoalHours, setWeeklyGoalHours } from "@utils/storage";

import MockTestsCard from "./mock.tests.card";

// chart series colors — validated for colour-blind separation (dataviz check)
const VIDEO_COLOR = "#208AEF";
const QUIZ_COLOR = "#E8862A";
const SELF_COLOR = "#1B7F4D";
const BAR_MAX_HEIGHT = 110;
const GOAL_OPTIONS = [5, 10, 15, 20, 30];
const POINTS_PER_LEVEL = 200;

type Strength = { label: string; color: string; bg: string; icon: keyof typeof Ionicons.glyphMap };

function strengthOf(pct: number): Strength {
  if (pct >= 70) return { label: "Strong", color: Colors.success, bg: Colors.successSoft, icon: "checkmark-circle" };
  if (pct >= 40) return { label: "Improving", color: "#B45309", bg: Colors.warningSoft, icon: "trending-up" };
  return { label: "Needs focus", color: Colors.danger, bg: Colors.dangerSoft, icon: "alert-circle" };
}

function formatDuration(seconds: number): string {
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function dayLabel(dateKey: string, style: "narrow" | "long"): string {
  const d = new Date(`${dateKey}T00:00:00`);
  return style === "narrow"
    ? d.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 2)
    : d.toLocaleDateString(undefined, { weekday: "long", month: "short", day: "numeric" });
}

interface Milestone {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  current: number;
  target: number;
}

function buildMilestones(
  analytics: MyAnalytics | null,
  stats: DashboardStats | null,
  courses: EnrolledCourse[],
): Milestone[] {
  const quizzes = analytics?.counts.quizzesTaken ?? stats?.totalAttempts ?? 0;
  return [
    { icon: "rocket", title: "First Step", detail: "Take your first quiz", current: quizzes, target: 1 },
    { icon: "flash", title: "Quiz Warrior", detail: "Complete 25 quizzes", current: quizzes, target: 25 },
    { icon: "flame", title: "On Fire", detail: "Keep a 7-day streak", current: analytics?.streakDays ?? 0, target: 7 },
    { icon: "time", title: "Deep Focus", detail: "Study 25 hours in total", current: Math.floor(analytics?.totals.totalHours ?? 0), target: 25 },
    { icon: "play-circle", title: "Lecture Pro", detail: "Finish 50 lectures", current: analytics?.counts.lecturesCompleted ?? 0, target: 50 },
    { icon: "star", title: "Topper", detail: "Score 90% or more", current: Math.round(stats?.bestPercentage ?? analytics?.quiz.bestPercentage ?? 0), target: 90 },
    { icon: "school", title: "Finisher", detail: "Complete a full course", current: courses.some((c) => c.progress.percentage >= 100) ? 1 : 0, target: 1 },
    { icon: "trophy", title: "Top 10", detail: "Reach the top 10 ranks", current: stats?.rank && stats.rank <= 10 ? 1 : 0, target: 1 },
  ];
}

export default function ProgressScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [analytics, setAnalytics] = useState<MyAnalytics | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [courses, setCourses] = useState<EnrolledCourse[]>([]);
  const [attempts, setAttempts] = useState<AttemptHistoryItem[]>([]);
  const [goalHours, setGoalHours] = useState(10);
  const [goalPickerOpen, setGoalPickerOpen] = useState(false);
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedAttempt, setSelectedAttempt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    // each source is optional — show whatever loads
    const [a, d, c, h, goal] = await Promise.allSettled([
      fetchMyAnalytics(),
      fetchDashboard(),
      fetchMyCourses(),
      fetchMyAttempts(),
      getWeeklyGoalHours(),
    ]);
    if (a.status === "fulfilled") setAnalytics(a.value);
    if (d.status === "fulfilled") setStats(d.value.stats);
    if (c.status === "fulfilled") setCourses(c.value);
    if (h.status === "fulfilled") setAttempts(h.value);
    if (goal.status === "fulfilled") setGoalHours(goal.value);
    if (a.status === "rejected" && d.status === "rejected") {
      const reason = a.reason;
      setError(reason instanceof Error ? reason.message : "Could not load your progress.");
    }
    setLoading(false);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  if (loading) return <LoadingView label="Crunching your progress..." />;
  if (error && !analytics && !stats) {
    return <ErrorState message={error} onRetry={() => void load()} />;
  }

  // --- derived numbers -----------------------------------------------------
  const daily = analytics?.daily ?? [];
  const weekSeconds = daily.reduce((sum, d) => sum + d.totalSeconds, 0);
  const goalPct = Math.min(100, Math.round((weekSeconds / 3600 / goalHours) * 100));
  const maxDaySeconds = Math.max(1, ...daily.map((d) => d.totalSeconds));
  const bestDay = daily.reduce<typeof daily[number] | null>(
    (best, d) => (d.totalSeconds > (best?.totalSeconds ?? 0) ? d : best),
    null,
  );
  const activeDays = daily.filter((d) => d.totalSeconds > 0).length;
  const focusDay = daily.find((d) => d.date === selectedDay) ?? null;

  const points = stats?.points ?? 0;
  const level = Math.floor(points / POINTS_PER_LEVEL) + 1;
  const levelPct = Math.round(((points % POINTS_PER_LEVEL) / POINTS_PER_LEVEL) * 100);

  const subjects = [...(analytics?.quizByType ?? [])].sort(
    (x, y) => y.averagePercentage - x.averagePercentage,
  );
  const weakest = subjects.length > 1 ? subjects[subjects.length - 1] : null;

  const trend = attempts.slice(0, 10).reverse();
  const trendAvg = trend.length
    ? Math.round(trend.reduce((s, t) => s + t.percentage, 0) / trend.length)
    : 0;
  const half = Math.floor(trend.length / 2);
  const trendDelta =
    trend.length >= 4
      ? Math.round(
          trend.slice(half).reduce((s, t) => s + t.percentage, 0) / (trend.length - half) -
            trend.slice(0, half).reduce((s, t) => s + t.percentage, 0) / half,
        )
      : null;
  const focusAttempt = trend.find((t) => t._id === selectedAttempt) ?? null;

  const answerTotal = (stats?.totalCorrect ?? 0) + (stats?.totalWrong ?? 0) + (stats?.totalSkipped ?? 0);
  const courseHours = new Map(
    (analytics?.courseStudy ?? []).map((c) => [c.courseId, c.watchedSeconds]),
  );

  const milestones = buildMilestones(analytics, stats, courses);
  const unlocked = milestones.filter((m) => m.current >= m.target).length;

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="My Progress"
        subtitle="Track your preparation journey"
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />
        }
      >
        {/* hero: level + headline numbers */}
        <LinearGradient colors={["#1C7FE6", "#0B4FAE"]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
          <View style={styles.heroTop}>
            <View style={styles.levelBadge}>
              <Text style={styles.levelNum}>{level}</Text>
              <Text style={styles.levelWord}>LEVEL</Text>
            </View>
            <View style={styles.flex}>
              <Text style={styles.heroTitle}>{points} points</Text>
              <Text style={styles.heroSub}>
                {POINTS_PER_LEVEL - (points % POINTS_PER_LEVEL)} points to level {level + 1}
              </Text>
              <View style={styles.heroTrack}>
                <View style={[styles.heroFill, { width: `${levelPct}%` }]} />
              </View>
            </View>
          </View>
          <View style={styles.heroStats}>
            <HeroStat icon="flame" value={String(analytics?.streakDays ?? 0)} label="Day streak" />
            <HeroStat icon="time" value={`${(analytics?.totals.totalHours ?? 0).toFixed(1)}h`} label="Studied" />
            <HeroStat icon="trophy" value={stats?.rank ? `#${stats.rank}` : "—"} label={stats?.totalRankedUsers ? `of ${stats.totalRankedUsers}` : "Rank"} />
            <HeroStat icon="stats-chart" value={`${stats?.accuracy ?? 0}%`} label="Accuracy" />
          </View>
        </LinearGradient>

        {/* weekly goal */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>Weekly goal</Text>
              <Text style={styles.cardSub}>Last 7 days · {activeDays}/7 active days</Text>
            </View>
            <Pressable style={styles.editBtn} onPress={() => setGoalPickerOpen(true)} hitSlop={6}>
              <Ionicons name="create-outline" size={14} color={Colors.primaryDark} />
              <Text style={styles.editText}>{goalHours}h goal</Text>
            </Pressable>
          </View>
          <View style={styles.goalRow}>
            <Text style={styles.goalValue}>{formatDuration(weekSeconds)}</Text>
            <Text style={styles.goalOf}>of {goalHours}h</Text>
            <View style={styles.flex} />
            <Text style={[styles.goalPct, goalPct >= 100 && { color: Colors.success }]}>
              {goalPct >= 100 ? "Goal reached 🎉" : `${goalPct}%`}
            </Text>
          </View>
          <View style={styles.track}>
            <View style={[styles.fill, { width: `${goalPct}%` }, goalPct >= 100 && { backgroundColor: Colors.success }]} />
          </View>
        </View>

        {/* 7-day activity */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <View style={styles.flex}>
              <Text style={styles.cardTitle}>Study activity</Text>
              <Text style={styles.cardSub}>
                {bestDay && bestDay.totalSeconds > 0
                  ? `Best day: ${dayLabel(bestDay.date, "long")} · ${formatDuration(bestDay.totalSeconds)}`
                  : "Watch lessons, take quizzes or track study time to fill this chart"}
              </Text>
            </View>
          </View>

          {daily.length > 0 ? (
            <>
              <View style={styles.chart}>
                <View style={styles.baseline} />
                {daily.map((day) => {
                  const videoH = (day.videoSeconds / maxDaySeconds) * BAR_MAX_HEIGHT;
                  const quizH = (day.quizSeconds / maxDaySeconds) * BAR_MAX_HEIGHT;
                  const selfH = ((day.selfStudySeconds ?? 0) / maxDaySeconds) * BAR_MAX_HEIGHT;
                  const selected = day.date === selectedDay;
                  const dimmed = selectedDay !== null && !selected;
                  return (
                    <Pressable
                      key={day.date}
                      style={styles.dayCol}
                      onPress={() => setSelectedDay(selected ? null : day.date)}
                      accessibilityLabel={`${dayLabel(day.date, "long")}: ${formatDuration(day.videoSeconds)} video, ${formatDuration(day.quizSeconds)} MCQ, ${formatDuration(day.selfStudySeconds ?? 0)} self-study`}
                    >
                      <View style={[styles.barSlot, dimmed && styles.dimmed]}>
                        {day.totalSeconds > 0 ? (
                          <>
                            {selfH > 0 ? (
                              <View style={[styles.bar, styles.barTop, { height: Math.max(3, selfH), backgroundColor: SELF_COLOR }, (quizH > 0 || videoH > 0) && styles.barGap]} />
                            ) : null}
                            {quizH > 0 ? (
                              <View style={[styles.bar, selfH > 0 ? styles.barBottom : styles.barTop, { height: Math.max(3, quizH), backgroundColor: QUIZ_COLOR }, videoH > 0 && styles.barGap]} />
                            ) : null}
                            {videoH > 0 ? (
                              <View style={[styles.bar, quizH > 0 || selfH > 0 ? styles.barBottom : styles.barTop, { height: Math.max(3, videoH), backgroundColor: VIDEO_COLOR }]} />
                            ) : null}
                          </>
                        ) : (
                          <View style={styles.barEmpty} />
                        )}
                      </View>
                      <Text style={[styles.dayLabel, selected && styles.dayLabelActive]}>
                        {dayLabel(day.date, "narrow")}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {focusDay ? (
                <View style={styles.tooltip}>
                  <Text style={styles.tooltipTitle}>{dayLabel(focusDay.date, "long")}</Text>
                  <View style={styles.tooltipRow}>
                    <View style={[styles.legendDot, { backgroundColor: VIDEO_COLOR }]} />
                    <Text style={styles.tooltipText}>Video lessons</Text>
                    <Text style={styles.tooltipValue}>{formatDuration(focusDay.videoSeconds)}</Text>
                  </View>
                  <View style={styles.tooltipRow}>
                    <View style={[styles.legendDot, { backgroundColor: QUIZ_COLOR }]} />
                    <Text style={styles.tooltipText}>MCQ practice</Text>
                    <Text style={styles.tooltipValue}>{formatDuration(focusDay.quizSeconds)}</Text>
                  </View>
                  <View style={styles.tooltipRow}>
                    <View style={[styles.legendDot, { backgroundColor: SELF_COLOR }]} />
                    <Text style={styles.tooltipText}>Self-study</Text>
                    <Text style={styles.tooltipValue}>{formatDuration(focusDay.selfStudySeconds ?? 0)}</Text>
                  </View>
                </View>
              ) : null}

              <View style={styles.legend}>
                <Legend color={VIDEO_COLOR} label={`Video · ${formatDuration(daily.reduce((s, d) => s + d.videoSeconds, 0))}`} />
                <Legend color={QUIZ_COLOR} label={`MCQ · ${formatDuration(daily.reduce((s, d) => s + d.quizSeconds, 0))}`} />
                <Legend color={SELF_COLOR} label={`Self-study · ${formatDuration(daily.reduce((s, d) => s + (d.selfStudySeconds ?? 0), 0))}`} />
                <Text style={styles.hint}>Tap a bar for details</Text>
              </View>
            </>
          ) : null}
        </View>

        {/* quiz performance */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>Quiz performance</Text>
          <View style={styles.tiles}>
            <Tile value={String(analytics?.counts.quizzesTaken ?? stats?.totalAttempts ?? 0)} label="Quizzes" />
            <Tile value={`${Math.round(analytics?.quiz.averagePercentage ?? stats?.averagePercentage ?? 0)}%`} label="Avg score" />
            <Tile value={`${Math.round(stats?.bestPercentage ?? analytics?.quiz.bestPercentage ?? 0)}%`} label="Best score" />
          </View>

          {answerTotal > 0 && stats ? (
            <View style={styles.answerBlock}>
              <View style={styles.answerBar}>
                {[
                  { n: stats.totalCorrect, c: Colors.success },
                  { n: stats.totalWrong, c: Colors.danger },
                  { n: stats.totalSkipped, c: "#B8C4D3" },
                ]
                  .filter((seg) => seg.n > 0)
                  .map((seg, i) => (
                    <View key={i} style={{ flex: seg.n, backgroundColor: seg.c }} />
                  ))}
              </View>
              <View style={styles.legend}>
                <Legend color={Colors.success} label={`Correct ${stats.totalCorrect}`} icon="checkmark" />
                <Legend color={Colors.danger} label={`Wrong ${stats.totalWrong}`} icon="close" />
                <Legend color="#B8C4D3" label={`Skipped ${stats.totalSkipped}`} icon="remove" />
              </View>
            </View>
          ) : null}

          {trend.length > 1 ? (
            <View style={styles.trendBlock}>
              <View style={styles.cardHead}>
                <Text style={styles.subTitle}>Last {trend.length} attempts</Text>
                {trendDelta !== null ? (
                  <View style={styles.deltaChip}>
                    <Ionicons
                      name={trendDelta >= 0 ? "trending-up" : "trending-down"}
                      size={13}
                      color={trendDelta >= 0 ? Colors.success : Colors.danger}
                    />
                    <Text style={styles.deltaText}>
                      {trendDelta >= 0 ? "+" : ""}
                      {trendDelta}% {trendDelta >= 0 ? "improving" : "dipping"}
                    </Text>
                  </View>
                ) : null}
              </View>
              <View style={styles.trendChart}>
                <View style={[styles.avgLine, { bottom: (trendAvg / 100) * 80 }]} />
                {trend.map((t) => {
                  const selected = t._id === selectedAttempt;
                  return (
                    <Pressable
                      key={t._id}
                      style={styles.trendCol}
                      onPress={() => setSelectedAttempt(selected ? null : t._id)}
                      accessibilityLabel={`${t.quizTitle}: ${t.percentage}%`}
                    >
                      <View
                        style={[
                          styles.trendBar,
                          { height: Math.max(3, (t.percentage / 100) * 80) },
                          selectedAttempt !== null && !selected && styles.dimmed,
                        ]}
                      />
                    </Pressable>
                  );
                })}
              </View>
              <Text style={styles.hint}>
                {focusAttempt
                  ? `${focusAttempt.quizTitle} · ${focusAttempt.score}/${focusAttempt.totalMarks} (${focusAttempt.percentage}%)`
                  : `Dashed line = your average (${trendAvg}%) · tap a bar`}
              </Text>
            </View>
          ) : null}
        </View>

        {/* mock tests logged by the student */}
        <MockTestsCard />

        {/* subject strengths */}
        {subjects.length > 0 ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Subject strengths</Text>
            {subjects.map((row) => {
              const s = strengthOf(row.averagePercentage);
              return (
                <View key={row.type} style={styles.subjectRow}>
                  <View style={styles.subjectTop}>
                    <Text style={styles.subjectName} numberOfLines={1}>{row.type}</Text>
                    <View style={[styles.statusChip, { backgroundColor: s.bg }]}>
                      <Ionicons name={s.icon} size={11} color={s.color} />
                      <Text style={[styles.statusText, { color: s.color }]}>{s.label}</Text>
                    </View>
                    <Text style={styles.subjectPct}>{row.averagePercentage}%</Text>
                  </View>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${row.averagePercentage}%`, backgroundColor: s.color }]} />
                  </View>
                  <Text style={styles.subjectMeta}>
                    {row.attempts} attempt{row.attempts === 1 ? "" : "s"} · best {row.bestPercentage}%
                  </Text>
                </View>
              );
            })}
            {weakest && weakest.averagePercentage < 70 ? (
              <Pressable style={styles.focusCard} onPress={() => router.push("/(tabs)/quiz")}>
                <Ionicons name="bulb" size={20} color="#B45309" />
                <View style={styles.flex}>
                  <Text style={styles.focusTitle}>Focus on {weakest.type}</Text>
                  <Text style={styles.focusSub}>
                    Your lowest average ({weakest.averagePercentage}%). A few more practice sets will lift your overall score.
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color="#B45309" />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {/* course progress */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>Course progress</Text>
            {courses.length > 0 ? (
              <Pressable hitSlop={6} onPress={() => router.push("/(routes)/my-courses")}>
                <Text style={styles.link}>See all</Text>
              </Pressable>
            ) : null}
          </View>
          {courses.length === 0 ? (
            <Pressable style={styles.emptyRow} onPress={() => router.push("/(routes)/courses")}>
              <Ionicons name="book-outline" size={18} color={Colors.primaryDark} />
              <Text style={styles.emptyText}>You haven’t enrolled yet — browse courses</Text>
              <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
            </Pressable>
          ) : (
            courses.map((course) => {
              const pct = course.progress.percentage;
              const watched = courseHours.get(course._id) ?? 0;
              return (
                <Pressable
                  key={course._id}
                  style={styles.courseRow}
                  onPress={() =>
                    router.push({ pathname: "/(routes)/course-player/[id]", params: { id: course._id } })
                  }
                >
                  <View style={styles.subjectTop}>
                    <Text style={styles.subjectName} numberOfLines={1}>{course.name}</Text>
                    <Text style={styles.subjectPct}>{pct}%</Text>
                  </View>
                  <View style={styles.track}>
                    <View style={[styles.fill, { width: `${pct}%` }, pct >= 100 && { backgroundColor: Colors.success }]} />
                  </View>
                  <Text style={styles.subjectMeta}>
                    {course.progress.lecturesCompleted}/{course.progress.totalLectures || course.lectureCount} lectures
                    {watched > 0 ? ` · ${formatDuration(watched)} watched` : ""}
                    {pct >= 100 ? " · Completed ✓" : ""}
                  </Text>
                </Pressable>
              );
            })
          )}
        </View>

        {/* milestones */}
        <View style={styles.card}>
          <View style={styles.cardHead}>
            <Text style={styles.cardTitle}>Achievements</Text>
            <Text style={styles.cardSub}>{unlocked}/{milestones.length} unlocked</Text>
          </View>
          <View style={styles.badges}>
            {milestones.map((m) => {
              const done = m.current >= m.target;
              const pct = Math.min(100, Math.round((m.current / m.target) * 100));
              return (
                <View key={m.title} style={[styles.badge, done && styles.badgeDone]}>
                  <View style={[styles.badgeIcon, done && styles.badgeIconDone]}>
                    <Ionicons name={done ? m.icon : "lock-closed"} size={18} color={done ? "#FFFFFF" : "#9AA9BC"} />
                  </View>
                  <Text style={styles.badgeTitle} numberOfLines={1}>{m.title}</Text>
                  <Text style={styles.badgeDetail} numberOfLines={2}>{m.detail}</Text>
                  {!done && m.target > 1 ? (
                    <View style={styles.badgeTrack}>
                      <View style={[styles.badgeFill, { width: `${pct}%` }]} />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>

      <Modal visible={goalPickerOpen} transparent animationType="fade" onRequestClose={() => setGoalPickerOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setGoalPickerOpen(false)}>
          <Pressable style={styles.sheet} onPress={() => undefined}>
            <Text style={styles.cardTitle}>Set your weekly study goal</Text>
            <Text style={styles.cardSub}>Hours of lessons + MCQ practice per week</Text>
            <View style={styles.goalOptions}>
              {GOAL_OPTIONS.map((h) => {
                const active = h === goalHours;
                return (
                  <Pressable
                    key={h}
                    style={[styles.goalOption, active && styles.goalOptionActive]}
                    onPress={() => {
                      setGoalHours(h);
                      void setWeeklyGoalHours(h);
                      setGoalPickerOpen(false);
                    }}
                  >
                    <Text style={[styles.goalOptionText, active && styles.goalOptionTextActive]}>{h}h</Text>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

function HeroStat({ icon, value, label }: { icon: keyof typeof Ionicons.glyphMap; value: string; label: string }) {
  return (
    <View style={styles.heroStat}>
      <Ionicons name={icon} size={15} color="rgba(255,255,255,0.85)" />
      <Text style={styles.heroStatValue}>{value}</Text>
      <Text style={styles.heroStatLabel} numberOfLines={1}>{label}</Text>
    </View>
  );
}

function Tile({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileValue}>{value}</Text>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

function Legend({ color, label, icon }: { color: string; label: string; icon?: keyof typeof Ionicons.glyphMap }) {
  return (
    <View style={styles.legendItem}>
      {icon ? (
        <View style={[styles.legendIcon, { backgroundColor: color }]}>
          <Ionicons name={icon} size={9} color="#FFFFFF" />
        </View>
      ) : (
        <View style={[styles.legendDot, { backgroundColor: color }]} />
      )}
      <Text style={styles.legendText}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.softBackground },
  flex: { flex: 1 },
  content: { padding: 16, gap: 14 },
  dimmed: { opacity: 0.35 },

  hero: { borderRadius: 22, padding: 18, gap: 18 },
  heroTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  levelBadge: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 1.5,
    borderColor: "rgba(255,255,255,0.35)",
    alignItems: "center",
    justifyContent: "center",
  },
  levelNum: { fontFamily: "Raleway_700Bold", fontSize: 24, color: "#FFFFFF" },
  levelWord: { fontFamily: "Nunito_700Bold", fontSize: 9, letterSpacing: 1.2, color: "rgba(255,255,255,0.8)" },
  heroTitle: { fontFamily: "Raleway_700Bold", fontSize: 20, color: "#FFFFFF" },
  heroSub: { fontFamily: "Nunito_400Regular", fontSize: 12.5, color: "rgba(255,255,255,0.8)", marginTop: 2 },
  heroTrack: { height: 7, borderRadius: 4, backgroundColor: "rgba(255,255,255,0.22)", marginTop: 9, overflow: "hidden" },
  heroFill: { height: "100%", borderRadius: 4, backgroundColor: "#FFFFFF" },
  heroStats: { flexDirection: "row", backgroundColor: "rgba(255,255,255,0.12)", borderRadius: 16, paddingVertical: 12 },
  heroStat: { flex: 1, alignItems: "center", gap: 3 },
  heroStatValue: { fontFamily: "Raleway_700Bold", fontSize: 16, color: "#FFFFFF" },
  heroStatLabel: { fontFamily: "Nunito_600SemiBold", fontSize: 11, color: "rgba(255,255,255,0.75)" },

  card: { backgroundColor: Colors.background, borderRadius: 18, padding: 16, gap: 12 },
  cardHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 },
  cardTitle: { fontFamily: "Raleway_700Bold", fontSize: 16, color: Colors.textPrimary },
  cardSub: { fontFamily: "Nunito_400Regular", fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  subTitle: { fontFamily: "Nunito_700Bold", fontSize: 13, color: Colors.textPrimary },
  link: { fontFamily: "Nunito_700Bold", fontSize: 13, color: Colors.primaryDark },
  hint: { fontFamily: "Nunito_400Regular", fontSize: 11.5, color: Colors.textMuted },

  editBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.chipBackground,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  editText: { fontFamily: "Nunito_700Bold", fontSize: 12, color: Colors.primaryDark },
  goalRow: { flexDirection: "row", alignItems: "baseline", gap: 6 },
  goalValue: { fontFamily: "Raleway_700Bold", fontSize: 26, color: Colors.textPrimary },
  goalOf: { fontFamily: "Nunito_600SemiBold", fontSize: 14, color: Colors.textMuted },
  goalPct: { fontFamily: "Nunito_700Bold", fontSize: 14, color: Colors.primaryDark },
  track: { height: 8, borderRadius: 4, backgroundColor: Colors.chipBackground, overflow: "hidden" },
  fill: { height: "100%", borderRadius: 4, backgroundColor: Colors.primary },

  chart: { flexDirection: "row", gap: 8, paddingTop: 6 },
  baseline: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 6 + BAR_MAX_HEIGHT,
    height: 1,
    backgroundColor: Colors.border,
  },
  dayCol: { flex: 1, alignItems: "center", gap: 6 },
  barSlot: { height: BAR_MAX_HEIGHT, width: "70%", maxWidth: 26, justifyContent: "flex-end" },
  bar: { width: "100%" },
  barTop: { borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  barBottom: {},
  barGap: { marginBottom: 2 },
  barEmpty: { height: 3, borderRadius: 2, backgroundColor: Colors.border },
  dayLabel: { fontFamily: "Nunito_600SemiBold", fontSize: 11, color: Colors.textMuted, height: 18 },
  dayLabelActive: { fontFamily: "Nunito_700Bold", color: Colors.textPrimary },
  tooltip: {
    backgroundColor: Colors.softBackground,
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  tooltipTitle: { fontFamily: "Nunito_700Bold", fontSize: 13, color: Colors.textPrimary },
  tooltipRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  tooltipText: { flex: 1, fontFamily: "Nunito_400Regular", fontSize: 12.5, color: Colors.textMuted },
  tooltipValue: { fontFamily: "Nunito_700Bold", fontSize: 12.5, color: Colors.textPrimary },
  legend: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 14 },
  legendItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  legendDot: { width: 10, height: 10, borderRadius: 3 },
  legendIcon: { width: 14, height: 14, borderRadius: 7, alignItems: "center", justifyContent: "center" },
  legendText: { fontFamily: "Nunito_600SemiBold", fontSize: 12, color: Colors.textPrimary },

  tiles: { flexDirection: "row", gap: 10 },
  tile: { flex: 1, backgroundColor: Colors.softBackground, borderRadius: 14, paddingVertical: 12, alignItems: "center", gap: 2 },
  tileValue: { fontFamily: "Raleway_700Bold", fontSize: 19, color: Colors.textPrimary },
  tileLabel: { fontFamily: "Nunito_600SemiBold", fontSize: 11.5, color: Colors.textMuted },
  answerBlock: { gap: 0 },
  answerBar: { flexDirection: "row", height: 12, borderRadius: 6, overflow: "hidden", gap: 2 },

  trendBlock: { gap: 10, marginTop: 4 },
  deltaChip: { flexDirection: "row", alignItems: "center", gap: 4 },
  deltaText: { fontFamily: "Nunito_700Bold", fontSize: 12, color: Colors.textPrimary },
  trendChart: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 6,
    height: 84,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  avgLine: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1,
    borderStyle: "dashed",
    borderColor: Colors.textMuted,
  },
  trendCol: { flex: 1, height: "100%", justifyContent: "flex-end", alignItems: "center" },
  trendBar: { width: "80%", maxWidth: 22, borderTopLeftRadius: 4, borderTopRightRadius: 4, backgroundColor: Colors.primary },

  subjectRow: { gap: 6 },
  subjectTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  subjectName: { flex: 1, fontFamily: "Nunito_700Bold", fontSize: 13.5, color: Colors.textPrimary },
  subjectPct: { fontFamily: "Nunito_700Bold", fontSize: 13, color: Colors.textPrimary, minWidth: 38, textAlign: "right" },
  subjectMeta: { fontFamily: "Nunito_400Regular", fontSize: 11.5, color: Colors.textMuted },
  statusChip: { flexDirection: "row", alignItems: "center", gap: 3, borderRadius: 999, paddingHorizontal: 7, paddingVertical: 2 },
  statusText: { fontFamily: "Nunito_700Bold", fontSize: 10.5 },
  focusCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.warningSoft,
    borderRadius: 14,
    padding: 12,
  },
  focusTitle: { fontFamily: "Nunito_700Bold", fontSize: 13.5, color: Colors.textPrimary },
  focusSub: { fontFamily: "Nunito_400Regular", fontSize: 12, lineHeight: 17, color: Colors.textMuted, marginTop: 2 },

  courseRow: { gap: 6, backgroundColor: Colors.softBackground, borderRadius: 14, padding: 12 },
  emptyRow: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: Colors.softBackground, borderRadius: 14, padding: 12 },
  emptyText: { flex: 1, fontFamily: "Nunito_600SemiBold", fontSize: 13, color: Colors.textPrimary },

  badges: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  badge: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: Colors.softBackground,
    borderRadius: 14,
    padding: 12,
    gap: 4,
  },
  badgeDone: { backgroundColor: "#EAF4FF" },
  badgeIcon: {
    width: 36,
    height: 36,
    borderRadius: 11,
    backgroundColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  badgeIconDone: { backgroundColor: Colors.primary },
  badgeTitle: { fontFamily: "Nunito_700Bold", fontSize: 13, color: Colors.textPrimary },
  badgeDetail: { fontFamily: "Nunito_400Regular", fontSize: 11.5, lineHeight: 15, color: Colors.textMuted },
  badgeTrack: { height: 4, borderRadius: 2, backgroundColor: Colors.border, marginTop: 4, overflow: "hidden" },
  badgeFill: { height: "100%", borderRadius: 2, backgroundColor: Colors.primary },

  backdrop: { flex: 1, backgroundColor: "rgba(11,31,58,0.45)", justifyContent: "center", padding: 24 },
  sheet: { backgroundColor: Colors.background, borderRadius: 20, padding: 20, gap: 4 },
  goalOptions: { flexDirection: "row", gap: 8, marginTop: 14 },
  goalOption: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.chipBackground,
    borderWidth: 1.5,
    borderColor: "transparent",
  },
  goalOptionActive: { borderColor: Colors.primary, backgroundColor: "#EAF4FF" },
  goalOptionText: { fontFamily: "Nunito_700Bold", fontSize: 14, color: Colors.textMuted },
  goalOptionTextActive: { color: Colors.primaryDark },
});
