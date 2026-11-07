import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import { Colors } from "@constants/Colors";
import React, { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import {
  Course,
  fetchCourses,
  fetchSubjects,
  SubjectListing,
} from "@utils/api";

const PLACEHOLDER_IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

export default function CoursesListScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [courses, setCourses] = useState<Course[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [query, setQuery] = useState("");
  // course-wise or subject-wise listing
  const [view, setView] = useState<"courses" | "subjects">("courses");
  const [subjects, setSubjects] = useState<SubjectListing[]>([]);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [data, subjectList] = await Promise.all([
        fetchCourses(),
        fetchSubjects().catch(() => [] as SubjectListing[]),
      ]);
      setCourses(data);
      setSubjects(subjectList);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load courses.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const visible = courses.filter((course) =>
    query.trim()
      ? course.name.toLowerCase().includes(query.trim().toLowerCase())
      : true,
  );

  const q = query.trim().toLowerCase();
  const visibleSubjects = subjects.filter((item) =>
    q
      ? item.subject.toLowerCase().includes(q) ||
        item.courseName.toLowerCase().includes(q)
      : true,
  );

  const refreshControl = (
    <RefreshControl
      refreshing={refreshing}
      onRefresh={async () => {
        setRefreshing(true);
        await load();
        setRefreshing(false);
      }}
      tintColor={Colors.primary}
      colors={[Colors.primary]}
    />
  );

  if (loading) return <LoadingView label="Loading courses..." />;

  if (error) {
    return <ErrorState message={error} onRetry={() => void load()} />;
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Courses"
        subtitle="Learn from our expert-led content"
        onBack={() => router.back()}
      />

      <View style={styles.searchWrap}>
        <Ionicons
          name="search"
          size={17}
          color={Colors.textMuted}
          style={styles.searchIcon}
        />
        <TextInput
          style={styles.searchInput}
          value={query}
          onChangeText={setQuery}
          placeholder={view === "subjects" ? "Search subjects..." : "Search courses..."}
          placeholderTextColor="#9AABC2"
        />
      </View>

      <View style={styles.toggle}>
        {(["courses", "subjects"] as const).map((v) => (
          <Pressable
            key={v}
            onPress={() => setView(v)}
            style={[styles.toggleItem, view === v && styles.toggleItemActive]}
          >
            <Text
              style={[styles.toggleText, view === v && styles.toggleTextActive]}
            >
              {v === "courses" ? "Full courses" : "By subject"}
            </Text>
          </Pressable>
        ))}
      </View>

      {view === "subjects" ? (
        <FlatList
          data={visibleSubjects}
          keyExtractor={(item) => `${item.courseId}-${item.subject}`}
          contentContainerStyle={{
            padding: 16,
            paddingBottom: insets.bottom + 30,
            gap: 14,
          }}
          refreshControl={refreshControl}
          ListEmptyComponent={
            <EmptyState
              emoji="📚"
              title="No subjects found"
              message={
                q
                  ? "Try a different search term."
                  : "No subjects are sold separately yet."
              }
            />
          }
          renderItem={({ item }) => (
            <Pressable
              style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
              onPress={() =>
                router.push({
                  pathname: "/(routes)/courses/[id]",
                  params: { id: item.courseId, subject: item.subject },
                })
              }
            >
              <Image
                source={{ uri: item.thumbnail?.url || PLACEHOLDER_IMAGE }}
                style={styles.thumbnail}
                resizeMode="cover"
              />
              <View style={styles.cardBody}>
                <Text style={styles.category} numberOfLines={1}>
                  {item.courseName}
                </Text>
                <Text style={styles.title} numberOfLines={2}>
                  {item.subject}
                </Text>
                <View style={styles.metaRow}>
                  <Ionicons name="layers-outline" size={13} color={Colors.textMuted} />
                  <Text style={styles.meta}>
                    {item.chapterCount} ch · {item.lectureCount} videos
                  </Text>
                  <View style={styles.priceWrap}>
                    <Ionicons name="pricetag-outline" size={13} color={Colors.primaryDark} />
                    <Text style={styles.price}>
                      {Number(item.price) === 0 ? "Free" : `Rs. ${item.price}`}
                    </Text>
                  </View>
                </View>
              </View>
            </Pressable>
          )}
        />
      ) : (
      <FlatList
        data={visible}
        keyExtractor={(item) => item._id}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: insets.bottom + 30,
          gap: 14,
        }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
        ListEmptyComponent={
          <EmptyState
            emoji="🎓"
            title="No courses found"
            message={
              query.trim()
                ? "Try a different search term."
                : "New courses are coming soon."
            }
          />
        }
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [
              styles.card,
              pressed && styles.cardPressed,
            ]}
            onPress={() => router.push(`/(routes)/courses/${item._id}`)}
          >
            <Image
              source={{ uri: item.thumbnail?.url || PLACEHOLDER_IMAGE }}
              style={styles.thumbnail}
              resizeMode="cover"
            />
            <View style={styles.cardBody}>
              {item.categories ? (
                <Text style={styles.category}>{item.categories}</Text>
              ) : null}
              <Text style={styles.title} numberOfLines={2}>
                {item.name}
              </Text>
              <View style={styles.metaRow}>
                <Ionicons name="play-circle-outline" size={13} color={Colors.textMuted} />
                <Text style={styles.meta}>
                  {item.usesSubjects && (item.subjects?.length ?? 0) > 0
                    ? `${item.subjects!.length} subject${item.subjects!.length === 1 ? "" : "s"}`
                    : "Self-paced"}
                </Text>
                <View style={styles.priceWrap}>
                  <Ionicons name="pricetag-outline" size={13} color={Colors.primaryDark} />
                  <Text style={styles.price}>
                    {Number(item.price) === 0 ? "Free" : `Rs. ${item.price}`}
                  </Text>
                </View>
              </View>
            </View>
          </Pressable>
        )}
      />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  searchWrap: {
    flexDirection: "row",
    alignItems: "center",
    marginHorizontal: 16,
    marginTop: 10,
    backgroundColor: Colors.background,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: 12,
  },
  toggle: {
    flexDirection: "row",
    marginHorizontal: 16,
    marginTop: 10,
    padding: 4,
    borderRadius: 13,
    backgroundColor: Colors.chipBackground,
  },
  toggleItem: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 10,
  },
  toggleItemActive: {
    backgroundColor: Colors.background,
  },
  toggleText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13,
    color: Colors.textMuted,
  },
  toggleTextActive: {
    fontFamily: "Nunito_700Bold",
    color: Colors.primaryDark,
  },
  searchIcon: {
    marginRight: 8,
  },
  searchInput: {
    flex: 1,
    paddingVertical: 11,
    fontFamily: "Nunito_400Regular",
    fontSize: 14,
    color: Colors.textPrimary,
  },
  card: {
    flexDirection: "row",
    backgroundColor: Colors.background,
    borderRadius: 16,
    overflow: "hidden",
    gap: 12,
    padding: 10,
  },
  cardPressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  thumbnail: {
    width: 104,
    height: 78,
    borderRadius: 12,
    backgroundColor: Colors.chipBackground,
  },
  cardBody: {
    flex: 1,
    justifyContent: "center",
    gap: 4,
  },
  category: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 10.5,
    color: Colors.primaryDark,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  title: {
    fontFamily: "Raleway_700Bold",
    fontSize: 14,
    lineHeight: 19,
    color: Colors.textPrimary,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    marginTop: 2,
  },
  meta: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  priceWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginLeft: "auto",
  },
  price: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12.5,
    color: Colors.primaryDark,
  },
});
