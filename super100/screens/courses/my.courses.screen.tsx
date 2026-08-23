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
  View,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { EnrolledCourse, fetchMyCourses } from "@utils/api";

const PLACEHOLDER_IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

export default function MyCoursesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [courses, setCourses] = useState<EnrolledCourse[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchMyCourses();
      setCourses(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load your courses.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingView label="Loading your courses..." />;

  if (error) {
    return <ErrorState message={error} onRetry={() => void load()} />;
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="My Courses"
        subtitle="Continue where you left off"
        onBack={() => router.back()}
      />

      <FlatList
        data={courses}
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
            emoji="📚"
            title="No courses yet"
            message="Browse our courses and enroll to start learning."
          />
        }
        renderItem={({ item }) => (
          <Pressable
            style={({ pressed }) => [styles.card, pressed && styles.pressed]}
            onPress={() => router.push(`/(routes)/course-player/${item._id}`)}
          >
            <Image
              source={{ uri: item.thumbnail?.url || PLACEHOLDER_IMAGE }}
              style={styles.thumbnail}
              resizeMode="cover"
            />
            <View style={styles.body}>
              <Text style={styles.name} numberOfLines={2}>
                {item.name}
              </Text>
              <View style={styles.progressRow}>
                <View style={styles.progressTrack}>
                  <View
                    style={[
                      styles.progressFill,
                      { width: `${item.progress.percentage}%` },
                    ]}
                  />
                </View>
                <Text style={styles.progressLabel}>
                  {item.progress.percentage}%
                </Text>
              </View>
              <Text style={styles.lectures}>
                {item.progress.lecturesCompleted}/{item.lectureCount} lectures ·{" "}
                {item.progress.percentage === 100 ? "Completed" : "In progress"}
              </Text>
            </View>
            <Ionicons name="play" size={18} color={Colors.primary} />
          </Pressable>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 10,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.99 }],
  },
  thumbnail: {
    width: 92,
    height: 68,
    borderRadius: 12,
    backgroundColor: Colors.chipBackground,
  },
  body: {
    flex: 1,
    gap: 5,
  },
  name: {
    fontFamily: "Raleway_700Bold",
    fontSize: 13.5,
    lineHeight: 18,
    color: Colors.textPrimary,
  },
  progressRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  progressTrack: {
    flex: 1,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.chipBackground,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: 3,
    backgroundColor: Colors.primary,
  },
  progressLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 11.5,
    color: Colors.primaryDark,
    width: 32,
    textAlign: "right",
  },
  lectures: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11,
    color: Colors.textMuted,
  },
});
