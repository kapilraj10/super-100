import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import { Colors } from "@constants/Colors";
import React, { useCallback, useEffect, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import {
  fetchQuizzes,
  fetchQuizCategories,
  mockNotice,
  QuizSummary,
} from "@utils/api";

export default function QuizzesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [quizzes, setQuizzes] = useState<QuizSummary[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [activeUnit, setActiveUnit] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [search, setSearch] = useState("");

  const load = useCallback(async (category: string | null) => {
    setError(null);
    try {
      const data = await fetchQuizzes(
        category ? { category } : undefined,
      );
      setQuizzes(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load quizzes.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(activeCategory);
    setActiveUnit(null);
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

  // only units that have a quiz right now, within the chosen category
  const units = activeCategory
    ? [...new Set(quizzes.map((q) => q.unit).filter(Boolean) as string[])]
    : [];
  const unitQuizzes =
    activeUnit && units.includes(activeUnit)
      ? quizzes.filter((q) => q.unit === activeUnit)
      : quizzes;
  const query = search.trim().toLowerCase();
  const visibleQuizzes = query
    ? unitQuizzes.filter((q) =>
        [q.title, q.unit, q.category, q.description]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(query)),
      )
    : unitQuizzes;

  return (
    <View style={styles.screen}>
      <View style={[styles.header, { paddingTop: insets.top + 14 }]}>
        <Text style={styles.title}>Quizzes</Text>
        <Text style={styles.subtitle}>
          Practice. Attempt. Improve your score.
        </Text>
      </View>

      {/* search */}
      <View style={styles.searchBar}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={17} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search quizzes, units, subjects..."
            placeholderTextColor="#9AABC2"
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
          />
          {search ? (
            <Pressable onPress={() => setSearch("")} hitSlop={8}>
              <Ionicons name="close-circle" size={17} color={Colors.textMuted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {/* categories */}
      <View style={styles.chipBar}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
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
              All
            </Text>
          </Pressable>
          {categories.map((category) => (
            <Pressable
              key={category}
              onPress={() =>
                setActiveCategory(category === activeCategory ? null : category)
              }
              style={[
                styles.chip,
                category === activeCategory && styles.chipActive,
              ]}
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
      </View>

      {units.length > 0 ? (
        <View style={styles.chipBar}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipRow}
          >
            {[null, ...units].map((unit) => (
              <Pressable
                key={unit ?? "all"}
                onPress={() => setActiveUnit(unit)}
                style={[styles.chip, activeUnit === unit && styles.chipActive]}
              >
                <Text
                  style={[
                    styles.chipText,
                    activeUnit === unit && styles.chipTextActive,
                  ]}
                >
                  {unit ?? "All units"}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      <ScrollView
        contentContainerStyle={[
          styles.list,
          { paddingBottom: insets.bottom + 90 },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={Colors.primary}
          />
        }
      >
        {loading ? (
          <LoadingView label="Loading quizzes..." />
        ) : error && quizzes.length === 0 ? (
          <ErrorState message={error} onRetry={() => void load(activeCategory)} />
        ) : quizzes.length === 0 ? (
          <EmptyState
            emoji="📚"
            title="No quizzes available yet"
            message={
              activeCategory
                ? `Nothing in ${activeCategory} right now. Try another category.`
                : "Check back soon — new quizzes are on the way."
            }
          />
        ) : visibleQuizzes.length === 0 ? (
          <EmptyState
            emoji="🔍"
            title="No matching quizzes"
            message={query ? `Nothing matches “${search.trim()}”. Try another word.` : "Try another unit."}
          />
        ) : (
          visibleQuizzes.map((quiz) => (
            <Pressable
              key={quiz._id}
              style={styles.card}
              onPress={() =>
                router.push({
                  pathname: "/(routes)/quiz-details/[id]",
                  params: { id: quiz._id },
                })
              }
            >
              <View style={styles.cardTopRow}>
                <View style={styles.categoryChip}>
                  <Text style={styles.categoryText}>
                    {quiz.unit ? `${quiz.category} · ${quiz.unit}` : quiz.category}
                  </Text>
                </View>
                {quiz.isPremium ? (
                  <View style={styles.premiumChip}>
                    <Ionicons name="lock-closed" size={10} color="#B45309" />
                    <Text style={styles.premiumText}>PRO</Text>
                  </View>
                ) : (
                  <View style={styles.freeChip}>
                    <Text style={styles.freeText}>FREE</Text>
                  </View>
                )}
              </View>

              <Text style={styles.cardTitle}>{quiz.title}</Text>
              <Text style={styles.cardDescription} numberOfLines={2}>
                {quiz.description}
              </Text>
              {mockNotice(quiz) ? (
                <Text style={styles.mockNotice}>Mock Test · {mockNotice(quiz)}</Text>
              ) : null}

              <View style={styles.metaRow}>
                <View style={styles.metaItem}>
                  <Ionicons name="help-circle-outline" size={14} color={Colors.textMuted} />
                  <Text style={styles.metaText}>{quiz.questionCount ?? 0} Qs</Text>
                </View>
                <View style={styles.metaItem}>
                  <Ionicons name="time-outline" size={14} color={Colors.textMuted} />
                  <Text style={styles.metaText}>{quiz.durationMinutes} min</Text>
                </View>
                <View style={styles.metaItem}>
                  <Ionicons name="bar-chart-outline" size={14} color={Colors.textMuted} />
                  <Text style={styles.metaText}>{quiz.difficulty}</Text>
                </View>
              </View>
            </Pressable>
          ))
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
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
  },
  searchBar: {
    backgroundColor: Colors.background,
    paddingHorizontal: 16,
    paddingBottom: 10,
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 42,
    paddingHorizontal: 12,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.softBackground,
  },
  searchInput: {
    flex: 1,
    fontFamily: "Nunito_400Regular",
    fontSize: 14,
    color: Colors.textPrimary,
    paddingVertical: 0,
  },
  chipBar: {
    backgroundColor: Colors.background,
    paddingTop: 4,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  chipRow: {
    paddingHorizontal: 16,
    gap: 8,
    alignItems: "center",
  },
  chip: {
    height: 34,
    paddingHorizontal: 16,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: 17,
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
    fontSize: 13,
    lineHeight: 17,
    color: Colors.primaryDark,
    textTransform: "capitalize",
    includeFontPadding: false,
  },
  chipTextActive: {
    color: Colors.textOnPrimary,
  },
  list: {
    padding: 16,
    gap: 12,
  },
  card: {
    backgroundColor: Colors.background,
    borderRadius: 18,
    padding: 15,
    gap: 8,
    shadowColor: Colors.primaryDeep,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  categoryChip: {
    backgroundColor: Colors.chipBackground,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  categoryText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 11,
    color: Colors.primaryDark,
  },
  premiumChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  premiumText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 10,
    color: "#B45309",
  },
  freeChip: {
    backgroundColor: "#EAF7EF",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
  },
  freeText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 10,
    color: "#1D7A46",
  },
  cardTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 16,
    color: Colors.textPrimary,
  },
  cardDescription: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textMuted,
  },
  mockNotice: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12,
    color: "#B45309",
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 16,
    marginTop: 2,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  metaText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
});
