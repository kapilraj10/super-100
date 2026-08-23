import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import { Colors } from "@constants/Colors";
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
import { Ionicons } from "@expo/vector-icons";

import {
  fetchLeaderboard,
  fetchQuizCategories,
  LeaderboardData,
} from "@utils/api";

const MEDALS = ["🥇", "🥈", "🥉"];

export default function LeaderboardScreen() {
  const insets = useSafeAreaInsets();

  const [data, setData] = useState<LeaderboardData | null>(null);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async (category: string | null) => {
    setError(null);
    try {
      const result = await fetchLeaderboard(category ?? undefined);
      setData(result);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not load the leaderboard.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(activeCategory);
  }, [activeCategory, load]);

  useEffect(() => {
    fetchQuizCategories()
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load(activeCategory);
    setRefreshing(false);
  }, [activeCategory, load]);

  const top3 = data?.leaderboard.slice(0, 3) ?? [];
  const rest = data?.leaderboard.slice(3) ?? [];

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.title}>Leaderboard</Text>
        <Text style={styles.subtitle}>
          Best score per quiz counts towards your points
        </Text>
      </View>

      {/* category chips */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroller}
        contentContainerStyle={styles.chipRow}
      >
        <Pressable
          onPress={() => setActiveCategory(null)}
          style={[styles.chip, activeCategory === null && styles.chipActive]}
        >
          <Text
            style={[
              styles.chipText,
              activeCategory === null && styles.chipTextActive,
            ]}
          >
            Overall
          </Text>
        </Pressable>
        {categories.map((category) => (
          <Pressable
            key={category}
            onPress={() =>
              setActiveCategory(category === activeCategory ? null : category)
            }
            style={[styles.chip, category === activeCategory && styles.chipActive]}
          >
            <Text
              style={[
                styles.chipText,
                category === activeCategory && styles.chipTextActive,
              ]}
            >
              {category}
            </Text>
          </Pressable>
        ))}
      </ScrollView>

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 90 },
        ]}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />
        }
      >
        {loading ? (
          <LoadingView label="Loading rankings..." />
        ) : error && !data ? (
          <ErrorState message={error} onRetry={() => void load(activeCategory)} />
        ) : !data || data.leaderboard.length === 0 ? (
          <EmptyState
            emoji="🏆"
            title="No rankings yet"
            message="Complete a quiz to appear on the leaderboard."
          />
        ) : (
          <>
            {/* my rank banner */}
            {data.me ? (
              <View style={styles.myRankCard}>
                <Ionicons name="person-circle" size={26} color={Colors.primary} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.myRankTitle}>
                    You are ranked #{data.me.rank} of {data.total}
                  </Text>
                  <Text style={styles.myRankMeta}>
                    {data.me.points} points · {data.me.accuracy}% accuracy
                  </Text>
                </View>
              </View>
            ) : (
              <View style={styles.myRankCard}>
                <Ionicons name="ribbon-outline" size={24} color={Colors.textMuted} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.myRankTitle}>Not ranked yet</Text>
                  <Text style={styles.myRankMeta}>
                    Complete a quiz to enter the leaderboard.
                  </Text>
                </View>
              </View>
            )}

            {/* podium */}
            {top3.length > 0 ? (
              <View style={top3.length === 3 ? styles.podiumRow : styles.podiumRowPartial}>
                {top3.map((entry, index) => (
                  <View key={entry.userId} style={styles.podiumItem}>
                    <Text allowFontScaling={false} style={styles.medal}>
                      {MEDALS[index]}
                    </Text>
                    <View
                      style={[
                        styles.podiumAvatar,
                        index === 0 && styles.podiumAvatarFirst,
                      ]}
                    >
                      <Ionicons name="person" size={index === 0 ? 22 : 18} color="#FFFFFF" />
                    </View>
                    <Text style={styles.podiumName} numberOfLines={1}>
                      {entry.name}
                    </Text>
                    <View
                      style={[
                        styles.podiumBase,
                        index === 0 && styles.podiumBaseFirst,
                        index === 2 && styles.podiumBaseThird,
                      ]}
                    >
                      <Text style={styles.podiumPoints}>{entry.points}</Text>
                      <Text style={styles.podiumPointsLabel}>pts</Text>
                    </View>
                  </View>
                ))}
              </View>
            ) : null}

            {/* remaining ranks */}
            {rest.map((entry) => (
              <View key={entry.userId} style={styles.row}>
                <Text style={styles.rankNumber}>#{entry.rank}</Text>
                <View style={styles.rowAvatar}>
                  <Ionicons name="person" size={15} color="#FFFFFF" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowName} numberOfLines={1}>
                    {entry.name}
                  </Text>
                  <Text style={styles.rowMeta}>
                    {entry.quizzesAttempted} quizzes · {entry.accuracy}% accuracy
                  </Text>
                </View>
                <Text style={styles.rowPoints}>{entry.points} pts</Text>
              </View>
            ))}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  header: {
    paddingHorizontal: 16,
    paddingBottom: 10,
    backgroundColor: Colors.background,
  },
  title: {
    fontFamily: "Raleway_700Bold",
    fontSize: 24,
    color: Colors.textPrimary,
  },
  subtitle: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    color: Colors.textMuted,
    marginTop: 2,
  },
  chipScroller: {
    backgroundColor: Colors.background,
    flexGrow: 0,
    paddingBottom: 10,
  },
  chipRow: {
    paddingHorizontal: 16,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
    backgroundColor: Colors.chipBackground,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  chipText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12.5,
    color: Colors.primaryDark,
  },
  chipTextActive: {
    color: Colors.textOnPrimary,
  },
  content: {
    padding: 16,
    gap: 10,
  },
  myRankCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: "#EAF4FF",
    borderColor: "#BFDDFB",
    borderWidth: 1,
    borderRadius: 16,
    padding: 13,
  },
  myRankTitle: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14.5,
    color: Colors.primaryDeep,
  },
  myRankMeta: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 1,
  },
  podiumRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "center",
    gap: 12,
    marginTop: 8,
  },
  podiumRowPartial: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 20,
    marginTop: 8,
  },
  podiumItem: {
    alignItems: "center",
    flex: 1,
    maxWidth: 120,
    gap: 6,
  },
  medal: {
    fontSize: 26,
  },
  podiumAvatar: {
    width: 44,
    height: 44,
    borderRadius: 15,
    backgroundColor: Colors.primaryDark,
    alignItems: "center",
    justifyContent: "center",
  },
  podiumAvatarFirst: {
    width: 54,
    height: 54,
    backgroundColor: Colors.primary,
  },
  podiumName: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12,
    color: Colors.textPrimary,
  },
  podiumBase: {
    width: "100%",
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    backgroundColor: "#D7E7F8",
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 14,
  },
  podiumBaseFirst: {
    paddingVertical: 30,
    backgroundColor: "#B9D9F8",
  },
  podiumBaseThird: {
    paddingVertical: 9,
  },
  podiumPoints: {
    fontFamily: "Raleway_700Bold",
    fontSize: 15,
    color: Colors.primaryDeep,
  },
  podiumPointsLabel: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 9.5,
    color: Colors.textMuted,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    backgroundColor: Colors.background,
    borderRadius: 15,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  rankNumber: {
    width: 36,
    fontFamily: "Raleway_700Bold",
    fontSize: 14,
    color: Colors.textMuted,
  },
  rowAvatar: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: Colors.primaryDark,
    alignItems: "center",
    justifyContent: "center",
  },
  rowName: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.textPrimary,
  },
  rowMeta: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  rowPoints: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.primaryDark,
  },
});
