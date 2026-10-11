import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import { Colors } from "@constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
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
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chipScroller}
      contentContainerStyle={styles.chipRow}
    >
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
  );
}

// ---------------------------------------------------------------------------
// Test rank — calculated automatically from quiz results
// ---------------------------------------------------------------------------

function Podium({ top3 }: { top3: LeaderboardEntry[] }) {
  // classic podium order: 2nd · 1st · 3rd
  const order = [top3[1], top3[0], top3[2]].filter(Boolean) as LeaderboardEntry[];
  return (
    <View style={styles.podium}>
      {order.map((entry) => {
        const place = entry.rank;
        const first = place === 1;
        const medal = MEDAL[place - 1] ?? MEDAL[2];
        return (
          <View key={entry.userId} style={styles.podiumItem}>
            {first ? <Ionicons name="trophy" size={22} color={MEDAL[0].ring} style={{ marginBottom: 2 }} /> : null}
            <Avatar name={entry.name} url={entry.avatar?.url} size={first ? 68 : 54} ring={medal.ring} />
            <Text style={styles.podiumName} numberOfLines={1}>
              {entry.name}
            </Text>
            <Text style={styles.podiumPoints}>{entry.points} pts</Text>
            <View
              style={[
                styles.podiumBase,
                { height: first ? 64 : place === 2 ? 46 : 34, backgroundColor: medal.bg, borderColor: medal.ring },
              ]}
            >
              <Text allowFontScaling={false} style={[styles.podiumPlace, { color: medal.text }]}>
                {place}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}

function TestRank({ myUserId }: { myUserId?: string }) {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<LeaderboardData | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [category, setCategory] = useState("Overall");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (cat: string) => {
    setError(null);
    try {
      setData(await fetchLeaderboard(cat === "Overall" ? undefined : cat));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the leaderboard.");
    } finally {
      setLoading(false);
    }
  }, []);

  // reloads when the tab is opened and when the category changes
  useFocusEffect(
    useCallback(() => {
      void load(category);
    }, [category, load]),
  );

  useEffect(() => {
    fetchQuizCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await load(category);
    setRefreshing(false);
  };

  const top3 = data?.leaderboard.slice(0, 3) ?? [];
  const rest = data?.leaderboard.slice(3) ?? [];

  return (
    <>
      <Chips
        items={["Overall", ...categories]}
        active={category}
        label={(c) => c}
        onSelect={(c) => setCategory(c === category && c !== "Overall" ? "Overall" : c)}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 90 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {loading ? (
          <LoadingView label="Loading rankings..." />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={() => void load(category)} />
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
              {data.me ? (
                <>
                  <View style={styles.myRankCircle}>
                    <Text allowFontScaling={false} style={styles.myRankHash}>#</Text>
                    <Text allowFontScaling={false} style={styles.myRankValue}>{data.me.rank}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.myTitle}>Your rank</Text>
                    <Text style={styles.mySub}>out of {data.total} students</Text>
                    <View style={styles.myStats}>
                      <MyStat icon="star" value={`${data.me.points}`} label="points" />
                      <MyStat icon="checkmark-circle" value={`${data.me.accuracy}%`} label="accuracy" />
                      <MyStat icon="document-text" value={`${data.me.quizzesAttempted}`} label="quizzes" />
                    </View>
                  </View>
                </>
              ) : (
                <>
                  <View style={styles.myRankCircle}>
                    <Ionicons name="ribbon-outline" size={26} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.myTitle}>Not ranked yet</Text>
                    <Text style={styles.mySub}>Complete a quiz to enter the leaderboard.</Text>
                  </View>
                </>
              )}
            </LinearGradient>

            {top3.length > 0 ? <Podium top3={top3} /> : null}

            {rest.length > 0 ? <Text style={styles.sectionTitle}>All rankings</Text> : null}
            {rest.map((entry) => {
              const isMe = entry.userId === myUserId;
              return (
                <View key={entry.userId} style={[styles.row, isMe && styles.rowMe]}>
                  <RankBadge rank={entry.rank} />
                  <Avatar name={entry.name} url={entry.avatar?.url} size={38} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowName} numberOfLines={1}>
                      {entry.name}
                      {isMe ? <Text style={styles.youTag}>  (You)</Text> : null}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {entry.quizzesAttempted} quizzes · {entry.accuracy}% accuracy
                    </Text>
                  </View>
                  <View style={styles.pointsPill}>
                    <Text style={styles.pointsText}>{entry.points}</Text>
                    <Text style={styles.pointsLabel}>pts</Text>
                  </View>
                </View>
              );
            })}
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
      <Ionicons name={icon} size={12} color="#CFE6FF" />
      <Text style={styles.myStatValue}>{value}</Text>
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
  subtitle: { fontFamily: "Nunito_400Regular", fontSize: 13, color: "#DCEBFF", marginTop: 2 },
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

  chipScroller: { flexGrow: 0, paddingTop: 12 },
  chipRow: { paddingHorizontal: 16, gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: { backgroundColor: Colors.primaryDeep, borderColor: Colors.primaryDeep },
  chipText: { fontFamily: "Nunito_700Bold", fontSize: 12.5, color: Colors.primaryDark },
  chipTextActive: { color: Colors.textOnPrimary },

  content: { padding: 16, gap: 10 },
  sectionTitle: { fontFamily: "Raleway_700Bold", fontSize: 15, color: Colors.textPrimary, marginTop: 6 },
  footnote: { fontFamily: "Nunito_400Regular", fontSize: 11.5, color: Colors.textMuted, textAlign: "center", marginTop: 6 },

  avatarFallback: { backgroundColor: Colors.primaryDark, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: "Nunito_700Bold", color: "#FFFFFF" },

  myCard: { flexDirection: "row", alignItems: "center", gap: 14, borderRadius: 18, padding: 16 },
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
  myRankHash: { fontFamily: "Raleway_700Bold", fontSize: 14, color: "#DCEBFF", marginTop: 4 },
  myRankValue: { fontFamily: "Raleway_700Bold", fontSize: 24, color: "#FFFFFF" },
  myTitle: { fontFamily: "Raleway_700Bold", fontSize: 16, color: "#FFFFFF" },
  mySub: { fontFamily: "Nunito_400Regular", fontSize: 12.5, color: "#DCEBFF" },
  myStats: { flexDirection: "row", gap: 12, marginTop: 8, flexWrap: "wrap" },
  myStat: { flexDirection: "row", alignItems: "center", gap: 3 },
  myStatValue: { fontFamily: "Nunito_700Bold", fontSize: 12.5, color: "#FFFFFF" },
  myStatLabel: { fontFamily: "Nunito_400Regular", fontSize: 11.5, color: "#CFE6FF" },

  podium: { flexDirection: "row", alignItems: "flex-end", justifyContent: "center", gap: 10, marginTop: 10 },
  podiumItem: { flex: 1, maxWidth: 118, alignItems: "center", gap: 4 },
  podiumName: { fontFamily: "Nunito_700Bold", fontSize: 12.5, color: Colors.textPrimary, marginTop: 2 },
  podiumPoints: { fontFamily: "Nunito_600SemiBold", fontSize: 11.5, color: Colors.textMuted },
  podiumBase: {
    width: "100%",
    marginTop: 4,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    borderWidth: 1,
    borderBottomWidth: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  podiumPlace: { fontFamily: "Raleway_700Bold", fontSize: 20 },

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
  rowMe: { borderColor: Colors.primary, backgroundColor: "#EEF6FF" },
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
  youTag: { fontFamily: "Nunito_600SemiBold", fontSize: 12, color: Colors.primaryDark },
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
    backgroundColor: "#EAF4FF",
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  scoreText: { fontFamily: "Nunito_700Bold", fontSize: 11.5, color: Colors.primaryDark },
  ceeMessage: { fontFamily: "Nunito_400Regular", fontStyle: "italic", fontSize: 12, color: Colors.textMuted },
});
