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

import { Course, fetchCourses } from "@utils/api";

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

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await fetchCourses();
      setCourses(data);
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
          placeholder="Search courses..."
          placeholderTextColor="#9AABC2"
        />
      </View>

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
                <Text style={styles.meta}>Self-paced</Text>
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
