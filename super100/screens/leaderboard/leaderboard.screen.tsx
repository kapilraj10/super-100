import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import { Colors } from "@constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useAuth } from "@hooks/useAuth";
import {
  CeeRanker,
  LeaderboardData,
  LeaderboardEntry,
  fetchCeeRankers,
  fetchLeaderboard,
  fetchQuizCategories,
} from "@utils/api";

type Tab = "test" | "cee";

// gold / silver / bronze for ranks 1–3
const MEDAL = [
  { ring: "#F5B700", bg: "#FFF6D6", text: "#8A6400" },
  { ring: "#A8B3C2", bg: "#EEF1F5", text: "#4A5568" },
  { ring: "#CD7F32", bg: "#FBEBDD", text: "#8A4B14" },
];

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? "") + (parts[1]?.[0] ?? "")).toUpperCase() || "?";
}

function Avatar({
  name,
  url,
  size,
  ring,
}: {
  name: string;
  url?: string;
  size: number;
  ring?: string;
}) {
  const style = {
    width: size,
    height: size,
    borderRadius: size / 2,
    borderWidth: ring ? 3 : 0,
    borderColor: ring,
  };
  if (url) {
    return <Image source={{ uri: url }} style={style} contentFit="cover" transition={150} />;
  }
  return (
    <View style={[styles.avatarFallback, style]}>
      <Text allowFontScaling={false} style={[styles.avatarText, { fontSize: size * 0.36 }]}>
        {initials(name)}
      </Text>
    </View>
  );
}

function RankBadge({ rank }: { rank: number }) {
  const medal = MEDAL[rank - 1];
  return (
    <View style={[styles.rankBadge, medal && { backgroundColor: medal.bg, borderColor: medal.ring }]}>
      <Text allowFontScaling={false} style={[styles.rankBadgeText, medal && { color: medal.text }]}>
        {rank}
      </Text>
    </View>
  );
}

function Chips<T extends string | number>({
  items,
  active,
  label,
  onSelect,
}: {
  items: T[];
  active: T;
  label: (item: T) => string;
  onSelect: (item: T) => void;
}) {
  return (
    <View style={styles.chipBar}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
        {items.map((item) => (
          <Pressable
            key={String(item)}
            onPress={() => onSelect(item)}
            style={[styles.chip, item === active && styles.chipActive]}
          >
            <Text style={[styles.chipText, item === active && styles.chipTextActive]}>
              {label(item)}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Test rank — calculated automatically from quiz results
// ---------------------------------------------------------------------------

function Podium({ top3, myUserId }: { top3: LeaderboardEntry[]; myUserId?: string }) {
  // classic podium order: 2nd · 1st · 3rd
  const order = [top3[1], top3[0], top3[2]].filter(Boolean) as LeaderboardEntry[];
  return (
    <LinearGradient colors={["#FFFFFF", "#EAF3FF"]} style={styles.stage}>
      <Text style={styles.stageTitle}>Top performers</Text>
      <View style={styles.podium}>
        {order.map((entry) => {
          const place = entry.rank;
          const first = place === 1;
          const medal = MEDAL[place - 1] ?? MEDAL[2];
          const size = first ? 74 : 58;
          const isMe = entry.userId === myUserId;
          return (
            <View key={entry.userId} style={styles.podiumItem}>
              {first ? (
                <Ionicons name="trophy" size={24} color={medal.ring} style={styles.crown} />
              ) : null}
              <View>
                <Avatar name={entry.name} url={entry.avatar?.url} size={size} ring={medal.ring} />
                <View style={[styles.medal, { backgroundColor: medal.ring }]}>
                  <Text allowFontScaling={false} style={styles.medalText}>{place}</Text>
                </View>
              </View>
              <Text style={[styles.podiumName, isMe && { color: Colors.primaryDark }]} numberOfLines={1}>
                {isMe ? "You" : entry.name}
              </Text>
              <View style={[styles.podiumPoints, { backgroundColor: medal.bg }]}>
                <Text style={[styles.podiumPointsText, { color: medal.text }]}>{entry.points} pts</Text>
              </View>
              <LinearGradient
                colors={[medal.ring, medal.bg]}
                style={[styles.podiumBase, { height: first ? 70 : place === 2 ? 50 : 38 }]}
              >
                <Text allowFontScaling={false} style={styles.podiumPlace}>
                  {place === 1 ? "1st" : place === 2 ? "2nd" : "3rd"}
                </Text>
              </LinearGradient>
            </View>
          );
        })}
      </View>
    </LinearGradient>
  );
}

function AccuracyBar({ value }: { value: number }) {
  const pct = Math.max(0, Math.min(100, value));
  const color = pct >= 75 ? Colors.success : pct >= 50 ? Colors.warning : Colors.danger;
  return (
    <View style={styles.barTrack}>
      <View style={[styles.barFill, { width: `${pct}%`, backgroundColor: color }]} />
    </View>
  );
}

function TestRank({ myUserId }: { myUserId?: string }) {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [category, setCategory] = useState("Overall");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [pageLoading, setPageLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const load = useCallback(async (cat: string, pg: number) => {
    setError(null);
    try {
      setData(await fetchLeaderboard(cat === "Overall" ? undefined : cat, pg));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the leaderboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  // reloads when the tab is opened and when the category changes
  useFocusEffect(
    useCallback(() => {
      void load(category, page).finally(() => setPageLoading(false));
    }, [category, page, load]),
  );

  // changing page re-runs the focus effect above, which fetches it
  const goToPage = (next: number) => {
    if (!data || next < 1 || next > data.totalPages || pageLoading) return;
    setPageLoading(true);
    setPage(next);
    scrollRef.current?.scrollTo({ y: 0, animated: true });
  };

  useEffect(() => {
    fetchQuizCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await load(category, page);
    setRefreshing(false);
  };

  // podium only on the first page; later pages are plain rows of 10
  const firstPage = (data?.page ?? 1) === 1;
  const top3 = firstPage ? data?.leaderboard.slice(0, 3) ?? [] : [];
  // the student right above me, to show how many points I need to pass them
  const nextUp = data?.ahead ?? undefined;
  const rest = firstPage ? data?.leaderboard.slice(3) ?? [] : data?.leaderboard ?? [];

  return (
    <>
      <Chips
        items={["Overall", ...categories]}
        active={category}
        label={(c) => c}
        onSelect={(c) => {
          setPage(1);
          setCategory(c === category && c !== "Overall" ? "Overall" : c);
        }}
      />
      <ScrollView
        ref={scrollRef}
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 90 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {loading ? (
          <LoadingView label="Loading rankings..." />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={() => void load(category, page)} />
        ) : !data || data.leaderboard.length === 0 ? (
          <EmptyState emoji="🏆" title="No rankings yet" message="Complete a quiz to appear on the leaderboard." />
        ) : (
          <>
            <LinearGradient
              colors={[...Colors.gradient]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.myCard}
            >
              <View style={styles.myBubble} />
              {data.me ? (
                <>
                  <View style={styles.myTop}>
                    <View style={styles.myRankCircle}>
                      <Text allowFontScaling={false} style={styles.myRankHash}>#</Text>
                      <Text allowFontScaling={false} style={styles.myRankValue}>{data.me.rank}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.myTitle}>Your rank</Text>
                      <Text style={styles.mySub}>out of {data.total} students</Text>
                    </View>
                    <View style={styles.topPill}>
                      <Text style={styles.topPillText}>
                        Top {Math.max(1, Math.ceil((data.me.rank / Math.max(data.total, 1)) * 100))}%
                      </Text>
                    </View>
                  </View>
                  <View style={styles.myStats}>
                    <MyStat icon="star" value={`${data.me.points}`} label="Points" />
                    <MyStat icon="checkmark-circle" value={`${data.me.accuracy}%`} label="Accuracy" />
                    <MyStat icon="document-text" value={`${data.me.quizzesAttempted}`} label="Quizzes" />
                  </View>
                  {nextUp ? (
                    <View style={styles.chase}>
                      <Ionicons name="trending-up" size={15} color="#FFFFFF" />
                      <Text style={styles.chaseText}>
                        {Math.max(1, nextUp.points - data.me.points + 1)} pts more to reach #{nextUp.rank}
                      </Text>
                    </View>
                  ) : data.me.rank === 1 ? (
                    <View style={styles.chase}>
                      <Ionicons name="trophy" size={15} color="#FFE08A" />
                      <Text style={styles.chaseText}>You are #1 — keep it up!</Text>
                    </View>
                  ) : null}
                </>
              ) : (
                <View style={styles.myTop}>
                  <View style={styles.myRankCircle}>
                    <Ionicons name="ribbon-outline" size={26} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.myTitle}>Not ranked yet</Text>
                    <Text style={styles.mySub}>Complete a quiz to enter the leaderboard.</Text>
                  </View>
                </View>
              )}
            </LinearGradient>

            {top3.length > 0 ? <Podium top3={top3} myUserId={myUserId} /> : null}

            {rest.length > 0 ? (
              <View style={styles.sectionRow}>
                <Text style={styles.sectionTitle}>
                  {firstPage
                    ? "All rankings"
                    : `Rank ${data.leaderboard[0]?.rank} – ${data.leaderboard[data.leaderboard.length - 1]?.rank}`}
                </Text>
                <Text style={styles.sectionMeta}>{data.total} students</Text>
              </View>
            ) : null}
            {rest.map((entry) => {
              const isMe = entry.userId === myUserId;
              return (
                <View key={entry.userId} style={[styles.row, isMe && styles.rowMe]}>
                  <RankBadge rank={entry.rank} />
                  <Avatar name={entry.name} url={entry.avatar?.url} size={38} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={styles.nameRow}>
                      <Text style={[styles.rowName, { flexShrink: 1 }]} numberOfLines={1}>
                        {entry.name}
                      </Text>
                      {isMe ? (
                        <View style={styles.youBadge}>
                          <Text style={styles.youBadgeText}>YOU</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text style={styles.rowMeta}>
                      {entry.quizzesAttempted} quizzes · {entry.accuracy}% accuracy
                    </Text>
                    <AccuracyBar value={entry.accuracy} />
                  </View>
                  <View style={styles.pointsPill}>
                    <Text style={styles.pointsText}>{entry.points}</Text>
                    <Text style={styles.pointsLabel}>pts</Text>
                  </View>
                </View>
              );
            })}
            {data.totalPages > 1 ? (
              <View style={styles.pager}>
                <Pressable
                  style={[styles.pagerBtn, data.page <= 1 && styles.pagerBtnDisabled]}
                  disabled={data.page <= 1 || pageLoading}
                  onPress={() => goToPage(data.page - 1)}
                  accessibilityLabel="Previous 10"
                >
                  <Ionicons name="chevron-back" size={16} color={data.page <= 1 ? Colors.textMuted : Colors.primaryDark} />
                  <Text style={[styles.pagerText, data.page <= 1 && styles.pagerTextDisabled]}>Previous</Text>
                </Pressable>
                {pageLoading ? (
                  <ActivityIndicator size="small" color={Colors.primary} />
                ) : (
                  <Text style={styles.pagerInfo}>
                    Page {data.page} of {data.totalPages}
                  </Text>
                )}
                <Pressable
                  style={[styles.pagerBtn, data.page >= data.totalPages && styles.pagerBtnDisabled]}
                  disabled={data.page >= data.totalPages || pageLoading}
                  onPress={() => goToPage(data.page + 1)}
                  accessibilityLabel="Next 10"
                >
                  <Text style={[styles.pagerText, data.page >= data.totalPages && styles.pagerTextDisabled]}>Next</Text>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={data.page >= data.totalPages ? Colors.textMuted : Colors.primaryDark}
                  />
                </Pressable>
              </View>
            ) : null}
            <Text style={styles.footnote}>Best score per quiz counts towards your points.</Text>
          </>
        )}
      </ScrollView>
    </>
  );
}

function MyStat({ icon, value, label }: { icon: keyof typeof Ionicons.glyphMap; value: string; label: string }) {
  return (
    <View style={styles.myStat}>
      <View style={styles.myStatTop}>
        <Ionicons name={icon} size={13} color="#D7EEFC" />
        <Text style={styles.myStatValue}>{value}</Text>
      </View>
      <Text style={styles.myStatLabel}>{label}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// CEE rankers — toppers added by the admin
// ---------------------------------------------------------------------------

function CeeRankers() {
  const insets = useSafeAreaInsets();
  const [years, setYears] = useState<number[]>([]);
  const [rankers, setRankers] = useState<CeeRanker[]>([]);
  const [year, setYear] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await fetchCeeRankers();
      setYears(result.years);
      setRankers(result.rankers);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load CEE rankers.");
    } finally {
      setLoading(false);
    }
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

  const activeYear = year !== null && years.includes(year) ? year : years[0];
  const list = rankers.filter((r) => r.year === activeYear);
  const topper = list[0];
  const others = list.slice(1);

  return (
    <>
      {years.length > 1 ? (
        <Chips items={years} active={activeYear} label={(y) => `CEE ${y}`} onSelect={setYear} />
      ) : null}
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 90 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {loading ? (
          <LoadingView label="Loading CEE rankers..." />
        ) : error && rankers.length === 0 ? (
          <ErrorState message={error} onRetry={() => void load()} />
        ) : !topper ? (
          <EmptyState emoji="🎓" title="No CEE rankers yet" message="Our CEE toppers will appear here soon." />
        ) : (
          <>
            <LinearGradient
              colors={["#FFF3C4", "#FFE08A"]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.topperCard}
            >
              <View style={styles.topperRibbon}>
                <Ionicons name="trophy" size={13} color="#8A6400" />
                <Text style={styles.topperRibbonText}>CEE {topper.year} · Rank {topper.rank}</Text>
              </View>
              <Avatar name={topper.name} url={topper.photo?.url} size={88} ring={MEDAL[0].ring} />
              <Text style={styles.topperName}>{topper.name}</Text>
              <CeeMeta ranker={topper} center />
              {topper.message ? <Text style={styles.topperMessage}>“{topper.message}”</Text> : null}
            </LinearGradient>

            {others.length > 0 ? <Text style={styles.sectionTitle}>CEE {activeYear} toppers</Text> : null}
            {others.map((r) => (
              <View key={r._id} style={styles.ceeRow}>
                <RankBadge rank={r.rank} />
                <Avatar name={r.name} url={r.photo?.url} size={52} ring={MEDAL[r.rank - 1]?.ring} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.rowName} numberOfLines={1}>{r.name}</Text>
                  <CeeMeta ranker={r} />
                  {r.message ? (
                    <Text style={styles.ceeMessage} numberOfLines={2}>“{r.message}”</Text>
                  ) : null}
                </View>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </>
  );
}

function CeeMeta({ ranker, center = false }: { ranker: CeeRanker; center?: boolean }) {
  const place = [ranker.college, ranker.district].filter(Boolean).join(" · ");
  return (
    <View style={[styles.ceeMeta, center && { alignItems: "center" }]}>
      {ranker.score != null ? (
        <View style={styles.scoreChip}>
          <Ionicons name="ribbon" size={11} color={Colors.primaryDark} />
          <Text style={styles.scoreText}>Score {ranker.score}</Text>
        </View>
      ) : null}
      {place ? (
        <Text style={[styles.rowMeta, center && { textAlign: "center" }]} numberOfLines={2}>
          {place}
        </Text>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------

export default function LeaderboardScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const [tab, setTab] = useState<Tab>("test");

  return (
    <View style={styles.screen}>
      <LinearGradient
        colors={[...Colors.gradient]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[styles.header, { paddingTop: insets.top + 14 }]}
      >
        <Text style={styles.title}>Rankings</Text>
        <Text style={styles.subtitle}>
          {tab === "test" ? "Live ranking from Super100 tests" : "Our toppers in the CEE exam"}
        </Text>
        <View style={styles.segment}>
          {(["test", "cee"] as Tab[]).map((t) => (
            <Pressable key={t} onPress={() => setTab(t)} style={[styles.segmentItem, tab === t && styles.segmentActive]}>
              <Ionicons
                name={t === "test" ? "podium" : "school"}
                size={15}
                color={tab === t ? Colors.primaryDark : "#FFFFFF"}
              />
              <Text style={[styles.segmentText, tab === t && styles.segmentTextActive]}>
                {t === "test" ? "Test Rank" : "CEE Rankers"}
              </Text>
            </Pressable>
          ))}
        </View>
      </LinearGradient>

      {tab === "test" ? <TestRank myUserId={user?._id} /> : <CeeRankers />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.softBackground },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 14,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
  },
  title: { fontFamily: "Raleway_700Bold", fontSize: 24, color: "#FFFFFF" },
  subtitle: { fontFamily: "Nunito_400Regular", fontSize: 13, color: "#D7EEFC", marginTop: 2 },
  segment: {
    flexDirection: "row",
    marginTop: 14,
    padding: 4,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.18)",
  },
  segmentItem: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 9,
    borderRadius: 11,
  },
  segmentActive: { backgroundColor: "#FFFFFF" },
  segmentText: { fontFamily: "Nunito_700Bold", fontSize: 14, color: "#FFFFFF" },
  segmentTextActive: { color: Colors.primaryDark },

  chipBar: { paddingTop: 12 },
  chipRow: { paddingHorizontal: 16, gap: 8, alignItems: "center" },
  chip: {
    height: 34,
    paddingHorizontal: 16,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 17,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: { backgroundColor: Colors.primaryDeep, borderColor: Colors.primaryDeep },
  chipText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    lineHeight: 17,
    color: Colors.primaryDark,
    textTransform: "capitalize",
    includeFontPadding: false,
  },
  chipTextActive: { color: Colors.textOnPrimary },

  content: { padding: 16, gap: 10 },
  sectionRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 6 },
  sectionTitle: { fontFamily: "Raleway_700Bold", fontSize: 15, color: Colors.textPrimary, marginTop: 6 },
  sectionMeta: { fontFamily: "Nunito_600SemiBold", fontSize: 12, color: Colors.textMuted },
  pager: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 4,
    gap: 10,
  },
  pagerBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.chipBackground,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  pagerBtnDisabled: { opacity: 0.5 },
  pagerText: { fontFamily: "Nunito_700Bold", fontSize: 13.5, color: Colors.primaryDark },
  pagerTextDisabled: { color: Colors.textMuted },
  pagerInfo: { fontFamily: "Nunito_600SemiBold", fontSize: 12.5, color: Colors.textMuted },
  footnote: { fontFamily: "Nunito_400Regular", fontSize: 11.5, color: Colors.textMuted, textAlign: "center", marginTop: 6 },

  avatarFallback: { backgroundColor: Colors.primaryDark, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: "Nunito_700Bold", color: "#FFFFFF" },

  myCard: { gap: 12, borderRadius: 20, padding: 16, overflow: "hidden" },
  myBubble: {
    position: "absolute",
    width: 170,
    height: 170,
    borderRadius: 85,
    backgroundColor: "rgba(255,255,255,0.08)",
    top: -60,
    right: -50,
  },
  myTop: { flexDirection: "row", alignItems: "center", gap: 14 },
  topPill: {
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  topPillText: { fontFamily: "Nunito_700Bold", fontSize: 12, color: "#FFFFFF" },
  chase: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: "rgba(0,0,0,0.12)",
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  chaseText: { fontFamily: "Nunito_700Bold", fontSize: 12.5, color: "#FFFFFF" },
  myRankCircle: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: "rgba(255,255,255,0.18)",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.5)",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
  },
  myRankHash: { fontFamily: "Raleway_700Bold", fontSize: 14, color: "#D7EEFC", marginTop: 4 },
  myRankValue: { fontFamily: "Raleway_700Bold", fontSize: 24, color: "#FFFFFF" },
  myTitle: { fontFamily: "Raleway_700Bold", fontSize: 16, color: "#FFFFFF" },
  mySub: { fontFamily: "Nunito_400Regular", fontSize: 12.5, color: "#D7EEFC" },
  myStats: { flexDirection: "row", gap: 8 },
  myStat: {
    flex: 1,
    gap: 2,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.14)",
  },
  myStatTop: { flexDirection: "row", alignItems: "center", gap: 4 },
  myStatValue: { fontFamily: "Raleway_700Bold", fontSize: 15, color: "#FFFFFF" },
  myStatLabel: { fontFamily: "Nunito_600SemiBold", fontSize: 11, color: "#D7EEFC" },

  stage: {
    borderRadius: 20,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingTop: 14,
    paddingHorizontal: 12,
    overflow: "hidden",
  },
  stageTitle: { fontFamily: "Raleway_700Bold", fontSize: 15, color: Colors.textPrimary, textAlign: "center" },
  podium: { flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 8, marginTop: 8 },
  podiumItem: { flex: 1, maxWidth: 120, alignItems: "center", gap: 5 },
  crown: { marginBottom: -2 },
  medal: {
    position: "absolute",
    bottom: -6,
    alignSelf: "center",
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  medalText: { fontFamily: "Nunito_700Bold", fontSize: 11, color: "#FFFFFF" },
  podiumName: { fontFamily: "Nunito_700Bold", fontSize: 13, color: Colors.textPrimary, marginTop: 6 },
  podiumPoints: { borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 },
  podiumPointsText: { fontFamily: "Nunito_700Bold", fontSize: 11.5 },
  podiumBase: {
    width: "100%",
    marginTop: 4,
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    alignItems: "center",
    paddingTop: 8,
  },
  podiumPlace: { fontFamily: "Raleway_700Bold", fontSize: 16, color: "#FFFFFF" },

  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: Colors.background,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  rowMe: { borderColor: Colors.primary, backgroundColor: "#EEF8FE" },
  rankBadge: {
    minWidth: 32,
    height: 32,
    paddingHorizontal: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  rankBadgeText: { fontFamily: "Raleway_700Bold", fontSize: 13.5, color: Colors.primaryDeep },
  rowName: { fontFamily: "Nunito_700Bold", fontSize: 14.5, color: Colors.textPrimary },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 6 },
  youBadge: { backgroundColor: Colors.primary, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  youBadgeText: { fontFamily: "Nunito_700Bold", fontSize: 9.5, color: "#FFFFFF" },
  barTrack: { height: 4, borderRadius: 2, backgroundColor: "#EEF8FE", overflow: "hidden", marginTop: 2 },
  barFill: { height: 4, borderRadius: 2 },
  rowMeta: { fontFamily: "Nunito_400Regular", fontSize: 12, color: Colors.textMuted },
  pointsPill: {
    alignItems: "center",
    backgroundColor: Colors.chipBackground,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 4,
  },
  pointsText: { fontFamily: "Raleway_700Bold", fontSize: 14, color: Colors.primaryDark },
  pointsLabel: { fontFamily: "Nunito_600SemiBold", fontSize: 9.5, color: Colors.textMuted },

  topperCard: { alignItems: "center", gap: 6, borderRadius: 20, padding: 18, paddingTop: 14 },
  topperRibbon: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: "rgba(255,255,255,0.7)",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginBottom: 6,
  },
  topperRibbonText: { fontFamily: "Nunito_700Bold", fontSize: 12, color: "#8A6400" },
  topperName: { fontFamily: "Raleway_700Bold", fontSize: 19, color: "#4A3300", marginTop: 4 },
  topperMessage: {
    fontFamily: "Nunito_400Regular",
    fontStyle: "italic",
    fontSize: 13,
    color: "#5C4300",
    textAlign: "center",
    marginTop: 4,
  },
  ceeRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
  },
  ceeMeta: { gap: 3, alignItems: "flex-start" },
  scoreChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#EEF8FE",
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  scoreText: { fontFamily: "Nunito_700Bold", fontSize: 11.5, color: Colors.primaryDark },
  ceeMessage: { fontFamily: "Nunito_400Regular", fontStyle: "italic", fontSize: 12, color: Colors.textMuted },
});
