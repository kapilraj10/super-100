import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import { Colors } from "@constants/Colors";
import { useAuth } from "@hooks/useAuth";
import React, { useCallback, useEffect, useState } from "react";
import {
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter, type Href } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import {
  DashboardData,
  EnrolledCourse,
  fetchDashboard,
  fetchMyCourses,
} from "@utils/api";

const QUICK_ACTIONS: Array<{
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  href: Href;
  tint: string;
  bg: string;
}> = [
  { label: "Courses", icon: "play-circle", href: "/(routes)/courses", tint: "#1A5FB4", bg: "#E7F0FC" },
  { label: "My Courses", icon: "book", href: "/(routes)/my-courses", tint: "#0B63D0", bg: "#EAF4FF" },
  { label: "Live", icon: "videocam", href: "/(routes)/live-classes", tint: "#D93025", bg: "#FDECEC" },
  { label: "Quizzes", icon: "grid", href: "/(tabs)/quiz", tint: "#7C3AED", bg: "#F1EAFE" },
  { label: "Routine", icon: "calendar", href: "/(routes)/routine", tint: "#0E7490", bg: "#E0F5F9" },
  { label: "Progress", icon: "analytics", href: "/(routes)/progress", tint: "#1B7F4D", bg: "#E6F6EE" },
  { label: "History", icon: "time", href: "/(routes)/history", tint: "#B45309", bg: "#FFF4E0" },
];

function StatCard({
  icon,
  value,
  label,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  value: string;
  label: string;
}) {
  return (
    <View style={styles.statCard}>
      <View style={styles.statIconWrap}>
        <Ionicons name={icon} size={18} color={Colors.primaryDark} />
      </View>
      <Text allowFontScaling={false} style={styles.statValue}>
        {value}
      </Text>
      <Text allowFontScaling={false} style={styles.statLabel}>
        {label}
      </Text>
    </View>
  );
}

export default function DashboardScreen() {
  const { user } = useAuth();
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [dashboard, setDashboard] = useState<DashboardData | null>(null);
  const [myCourses, setMyCourses] = useState<EnrolledCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [studyPickerOpen, setStudyPickerOpen] = useState(false);

  const openStudy = (mode: "app" | "manual") => {
    setStudyPickerOpen(false);
    router.push({ pathname: "/(routes)/study", params: { mode } });
  };

  const load = useCallback(async () => {
    setError(null);
    try {
      const [data, courses] = await Promise.all([
        fetchDashboard(),
        // non-fatal: dashboard still renders if the course service hiccups
        fetchMyCourses().catch(() => [] as EnrolledCourse[]),
      ]);
      setDashboard(data);
      setMyCourses(courses.filter((c) => c.progress.percentage < 100).slice(0, 3));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load your dashboard.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const firstName = user?.name?.split(" ")[0] ?? "there";

  const renderContent = () => {
    if (loading) {
      return <LoadingView label="Preparing your dashboard..." />;
    }
    if (error && !dashboard) {
      return <ErrorState message={error} onRetry={() => void load()} />;
    }
    if (!dashboard) {
      return (
        <EmptyState
          emoji="🧭"
          title="Nothing here yet"
          message="Start your first quiz to see your progress."
        />
      );
    }

    const { stats, recentAttempts, recommendedQuizzes } = dashboard;

    return (
      <>
        {/* stats grid */}
        <View style={styles.statsGrid}>
          <StatCard
            icon="checkmark-circle"
            value={String(stats.totalAttempts)}
            label="Quizzes Taken"
          />
          <StatCard
            icon="stats-chart"
            value={`${stats.accuracy}%`}
            label="Accuracy"
          />
          <StatCard
            icon="trophy"
            value={stats.rank ? `#${stats.rank}` : "—"}
            label="Rank"
          />
          <StatCard
            icon="star"
            value={String(stats.points)}
            label="Points"
          />
        </View>

        {/* progress snapshot */}
        <Pressable
          style={styles.progressCard}
          onPress={() => router.push("/(routes)/progress")}
        >
          <View style={styles.progressIcon}>
            <Ionicons name="analytics" size={20} color={Colors.primaryDark} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.progressCardTitle}>My Progress</Text>
            <Text style={styles.progressCardSub}>
              Avg {stats.averagePercentage}% · Best {stats.bestPercentage}% · Weekly goal & achievements
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
        </Pressable>

        {/* quick actions */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Quick Start</Text>
        </View>
        <View style={styles.quickGrid}>
          <Pressable
            style={({ pressed }) => [styles.quickCard, pressed && { opacity: 0.85 }]}
            onPress={() => setStudyPickerOpen(true)}
          >
            <View style={[styles.quickIcon, { backgroundColor: "#E6F6EE" }]}>
              <Ionicons name="stopwatch" size={20} color="#1B7F4D" />
            </View>
            <Text style={styles.quickLabel} numberOfLines={1}>
              Study Time
            </Text>
          </Pressable>
          {QUICK_ACTIONS.map((action) => (
            <Pressable
              key={action.label}
              style={({ pressed }) => [styles.quickCard, pressed && { opacity: 0.85 }]}
              onPress={() => router.push(action.href)}
            >
              <View style={[styles.quickIcon, { backgroundColor: action.bg }]}>
                <Ionicons name={action.icon} size={20} color={action.tint} />
              </View>
              <Text style={styles.quickLabel} numberOfLines={1}>
                {action.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {/* continue learning */}
        {myCourses.length > 0 ? (
          <>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Continue Learning</Text>
              <Pressable hitSlop={6} onPress={() => router.push("/(routes)/my-courses")}>
                <Text style={styles.sectionAction}>See All</Text>
              </Pressable>
            </View>
            {myCourses.map((course) => (
              <Pressable
                key={course._id}
                style={styles.learnCard}
                onPress={() =>
                  router.push({
                    pathname: "/(routes)/course-player/[id]",
                    params: { id: course._id },
                  })
                }
              >
                <View style={styles.learnPlay}>
                  <Ionicons name="play" size={15} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1, gap: 5 }}>
                  <Text style={styles.learnTitle} numberOfLines={1}>
                    {course.name}
                  </Text>
                  <View style={styles.progressRow}>
                    <View style={styles.progressTrack}>
                      <View
                        style={[styles.progressFill, { width: `${course.progress.percentage}%` }]}
                      />
                    </View>
                    <Text style={styles.progressPct}>{course.progress.percentage}%</Text>
                  </View>
                </View>
                <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
              </Pressable>
            ))}
          </>
        ) : null}

        {/* recent attempts */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Attempts</Text>
          {recentAttempts.length > 0 ? (
            <Pressable hitSlop={6} onPress={() => router.push("/(routes)/history")}>
              <Text style={styles.sectionAction}>See All</Text>
            </Pressable>
          ) : null}
        </View>
        {recentAttempts.length === 0 ? (
          <EmptyState
            emoji="📝"
            title="No attempts yet"
            message="Take your first quiz and your results will appear here."
          />
        ) : (
          recentAttempts.map((attempt) => (
            <Pressable
              key={attempt._id}
              style={styles.attemptCard}
              onPress={() =>
                router.push({
                  pathname: "/(routes)/quiz-result/[id]",
                  params: { id: attempt._id },
                })
              }
            >
              <View style={styles.attemptLeft}>
                <Text style={styles.attemptTitle} numberOfLines={1}>
                  {attempt.quizTitle}
                </Text>
                <Text style={styles.attemptMeta}>
                  {new Date(attempt.submittedAt).toLocaleDateString()}
                </Text>
              </View>
              <View style={styles.scoreBadge}>
                <Text style={styles.scoreText}>
                  {attempt.score}/{attempt.totalMarks}
                </Text>
                <Text style={styles.scorePct}>{attempt.percentage}%</Text>
              </View>
            </Pressable>
          ))
        )}

        {/* recommended quizzes */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recommended For You</Text>
          <Pressable hitSlop={6} onPress={() => router.push("/(tabs)/quiz")}>
            <Text style={styles.sectionAction}>Browse</Text>
          </Pressable>
        </View>
        {recommendedQuizzes.length === 0 ? (
          <EmptyState
            emoji="🎉"
            title="All caught up!"
            message="You have attempted every available quiz."
          />
        ) : (
          recommendedQuizzes.map((quiz) => (
            <Pressable
              key={quiz._id}
              style={styles.quizCard}
              onPress={() =>
                router.push({
                  pathname: "/(routes)/quiz-details/[id]",
                  params: { id: quiz._id },
                })
              }
            >
              <View style={styles.quizCardTop}>
                <Text style={styles.quizCardTitle} numberOfLines={1}>
                  {quiz.title}
                </Text>
                {quiz.isPremium ? (
                  <View style={styles.premiumChip}>
                    <Ionicons name="lock-closed" size={10} color="#B45309" />
                    <Text style={styles.premiumText}>PRO</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.quizCardMeta}>
                {quiz.questionCount} questions · {quiz.durationMinutes} min ·{" "}
                {quiz.category}
              </Text>
            </Pressable>
          ))
        )}
      </>
    );
  };

  return (
    <ScrollView
      style={styles.screen}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 90 },
      ]}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
      }
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.hello}>Hello 👋</Text>
          <Text style={styles.name}>{firstName}</Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            style={styles.iconButton}
            hitSlop={4}
            onPress={() => router.push("/(routes)/notifications")}
          >
            <Ionicons name="notifications-outline" size={22} color={Colors.textPrimary} />
          </Pressable>
          <Pressable
            style={styles.avatarButton}
            hitSlop={4}
            onPress={() => router.push("/(tabs)/profile")}
          >
            <Ionicons name="person" size={18} color={Colors.textOnPrimary} />
          </Pressable>
        </View>
      </View>

      {renderContent()}

      {/* Study Time: pick how you're studying */}
      <Modal
        visible={studyPickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setStudyPickerOpen(false)}
      >
        <Pressable style={styles.sheetBackdrop} onPress={() => setStudyPickerOpen(false)}>
          <Pressable style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
            <View style={styles.sheetHandle} />
            <Text style={styles.sheetTitle}>Study Time</Text>
            <Text style={styles.sheetSub}>How are you studying today?</Text>
            <StudyOption
              icon="stopwatch"
              title="Learn with Super100"
              detail="Start a stopwatch — it keeps running even if you close the app"
              primary
              onPress={() => openStudy("app")}
            />
            <StudyOption
              icon="create"
              title="Learn without Super100"
              detail="Studied from books or a class? Add the time yourself"
              onPress={() => openStudy("manual")}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}

function StudyOption({
  icon,
  title,
  detail,
  primary = false,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  primary?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.studyOption, primary && styles.studyOptionPrimary, pressed && { opacity: 0.85 }]}
      onPress={onPress}
    >
      <View style={[styles.studyOptionIcon, primary && styles.studyOptionIconPrimary]}>
        <Ionicons name={icon} size={22} color={primary ? "#FFFFFF" : Colors.primaryDark} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.studyOptionTitle}>{title}</Text>
        <Text style={styles.studyOptionDetail}>{detail}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  sheetBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(11,31,58,0.45)",
  },
  sheet: {
    backgroundColor: Colors.background,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 18,
    paddingTop: 10,
    gap: 12,
  },
  sheetHandle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.dotInactive,
    marginBottom: 6,
  },
  sheetTitle: { fontFamily: "Raleway_700Bold", fontSize: 18, color: Colors.textPrimary },
  sheetSub: { fontFamily: "Nunito_400Regular", fontSize: 13.5, color: Colors.textMuted, marginTop: -6 },
  studyOption: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.chipBackground,
  },
  studyOptionPrimary: { borderColor: Colors.primary, backgroundColor: "#EEF6FF" },
  studyOptionIcon: {
    width: 44,
    height: 44,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EAF4FF",
  },
  studyOptionIconPrimary: { backgroundColor: Colors.primary },
  studyOptionTitle: { fontFamily: "Nunito_700Bold", fontSize: 15, color: Colors.textPrimary },
  studyOptionDetail: { fontFamily: "Nunito_400Regular", fontSize: 12.5, color: Colors.textMuted, marginTop: 2 },
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  content: {
    paddingHorizontal: 16,
    gap: 16,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  hello: {
    fontFamily: "Nunito_400Regular",
    fontSize: 14,
    color: Colors.textMuted,
  },
  name: {
    fontFamily: "Raleway_700Bold",
    fontSize: 24,
    color: Colors.textPrimary,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  statsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  statCard: {
    flexGrow: 1,
    minWidth: "47%",
    backgroundColor: Colors.background,
    borderRadius: 18,
    padding: 14,
    gap: 4,
    shadowColor: Colors.primaryDeep,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  statIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 2,
  },
  statValue: {
    fontFamily: "Raleway_700Bold",
    fontSize: 21,
    color: Colors.textPrimary,
  },
  statLabel: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 6,
  },
  sectionTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 16.5,
    color: Colors.textPrimary,
  },
  sectionAction: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: Colors.primaryDark,
  },
  quickGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  quickCard: {
    width: "31%",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.background,
    borderRadius: 16,
    paddingVertical: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  quickIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  quickLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12.5,
    color: Colors.textPrimary,
  },
  progressCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  progressIcon: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: "#E6F6EE",
    alignItems: "center",
    justifyContent: "center",
  },
  progressCardTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 15,
    color: Colors.textPrimary,
  },
  progressCardSub: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  learnCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  learnPlay: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  learnTitle: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.textPrimary,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  progressTrack: {
    flex: 1,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.chipBackground,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  progressPct: {
    fontFamily: "Nunito_700Bold",
    fontSize: 11,
    color: Colors.primaryDark,
  },
  attemptCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.background,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  attemptLeft: {
    flex: 1,
    marginRight: 10,
    gap: 2,
  },
  attemptTitle: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14.5,
    color: Colors.textPrimary,
  },
  attemptMeta: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: Colors.textMuted,
  },
  scoreBadge: {
    alignItems: "flex-end",
    backgroundColor: Colors.chipBackground,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 12,
  },
  scoreText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: Colors.primaryDark,
  },
  scorePct: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11,
    color: Colors.textMuted,
  },
  quizCard: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 13,
    gap: 5,
  },
  quizCardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  quizCardTitle: {
    flexShrink: 1,
    fontFamily: "Nunito_700Bold",
    fontSize: 14.5,
    color: Colors.textPrimary,
  },
  premiumChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 7,
  },
  premiumText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 9.5,
    color: "#B45309",
  },
  quizCardMeta: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    color: Colors.textMuted,
  },
});
