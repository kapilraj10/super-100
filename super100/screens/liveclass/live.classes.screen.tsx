import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import { Colors } from "@constants/Colors";
import DateTimePicker, {
  DateTimePickerAndroid,
} from "@react-native-community/datetimepicker";
import { router } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Platform,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useAuth } from "@hooks/useAuth";

import {
  canJoinLiveClass,
  Course,
  createLiveClass,
  deleteLiveClass,
  fetchCourses,
  fetchLiveClasses,
  LiveClass,
} from "@utils/api";

const DEFAULT_DURATION = 40;

function formatWhen(iso: string | Date): string {
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const nextHour = () => {
  const d = new Date(Date.now() + 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  return d;
};

function openMeeting(item: LiveClass) {
  router.push({
    pathname: "/(routes)/meeting/[id]",
    params: { id: item._id, title: item.title },
  });
}

// admin-only: schedule a Zoom meeting
function CreateMeetingForm({ onCreated }: { onCreated: () => void }) {
  const [topic, setTopic] = useState("");
  const [startAt, setStartAt] = useState<Date>(nextHour);
  const [duration, setDuration] = useState(String(DEFAULT_DURATION));
  const [saving, setSaving] = useState(false);
  const [audience, setAudience] = useState<"free" | "courses">("free");
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [paidCourses, setPaidCourses] = useState<Course[]>([]);

  useEffect(() => {
    fetchCourses()
      .then((list) => setPaidCourses(list.filter((c) => Number(c.price) > 0)))
      .catch(() => setPaidCourses([]));
  }, []);

  const toggleCourse = (id: string) =>
    setCourseIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id],
    );

  const pickAndroid = () => {
    DateTimePickerAndroid.open({
      value: startAt,
      mode: "date",
      minimumDate: new Date(),
      onValueChange: (_event, date) => {
        DateTimePickerAndroid.open({
          value: date,
          mode: "time",
          onValueChange: (_e, time) => setStartAt(time),
        });
      },
    });
  };

  const submit = async () => {
    const minutes = Number(duration);
    if (!topic.trim()) {
      Alert.alert("Topic required", "Give the class a topic.");
      return;
    }
    if (!Number.isFinite(minutes) || minutes < 5 || minutes > 1440) {
      Alert.alert("Invalid duration", "Duration must be 5–1440 minutes.");
      return;
    }
    if (audience === "courses" && courseIds.length === 0) {
      Alert.alert("Pick a course", "Select at least one course, or make the class free.");
      return;
    }
    setSaving(true);
    try {
      await createLiveClass({
        topic: topic.trim(),
        startTime: startAt.toISOString(),
        duration: Math.round(minutes),
        audience,
        courseIds: audience === "courses" ? courseIds : [],
      });
      setTopic("");
      setAudience("free");
      setCourseIds([]);
      setStartAt(nextHour());
      setDuration(String(DEFAULT_DURATION));
      onCreated();
    } catch (err) {
      Alert.alert(
        "Could not create meeting",
        err instanceof Error ? err.message : "Please try again.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <View style={styles.formCard}>
      <Text style={styles.formTitle}>Schedule a Zoom class</Text>
      <TextInput
        style={styles.input}
        value={topic}
        onChangeText={setTopic}
        placeholder="Topic, e.g. Biology doubt session"
        placeholderTextColor={Colors.textMuted}
        maxLength={200}
      />
      <View style={styles.formRow}>
        {Platform.OS === "android" ? (
          <Pressable style={[styles.input, styles.flex]} onPress={pickAndroid}>
            <Text style={styles.inputText}>🗓 {formatWhen(startAt)}</Text>
          </Pressable>
        ) : (
          <View style={styles.flex}>
            <DateTimePicker
              value={startAt}
              mode="datetime"
              minimumDate={new Date()}
              onValueChange={(_e, date) => setStartAt(date)}
            />
          </View>
        )}
        <TextInput
          style={[styles.input, styles.durationInput]}
          value={duration}
          onChangeText={setDuration}
          keyboardType="number-pad"
          placeholder="min"
          placeholderTextColor={Colors.textMuted}
        />
      </View>
      <Text style={styles.formLabel}>Who can see this class?</Text>
      <View style={styles.optionRow}>
        {(["free", "courses"] as const).map((value) => (
          <Pressable
            key={value}
            style={[styles.option, audience === value && styles.optionActive]}
            onPress={() => setAudience(value)}
          >
            <Text style={[styles.optionText, audience === value && styles.optionTextActive]}>
              {value === "free" ? "Free · all students" : "Paid courses"}
            </Text>
          </Pressable>
        ))}
      </View>
      {audience === "courses" ? (
        paidCourses.length === 0 ? (
          <Text style={styles.meta}>No paid courses yet.</Text>
        ) : (
          <View style={styles.optionRow}>
            {paidCourses.map((course) => {
              const selected = courseIds.includes(course._id);
              return (
                <Pressable
                  key={course._id}
                  style={[styles.option, selected && styles.optionActive]}
                  onPress={() => toggleCourse(course._id)}
                >
                  <Text style={[styles.optionText, selected && styles.optionTextActive]}>
                    {selected ? "✓ " : ""}
                    {course.name}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )
      ) : null}
      <Pressable
        style={({ pressed }) => [styles.joinButton, pressed && styles.joinPressed]}
        onPress={() => void submit()}
        disabled={saving}
      >
        {saving ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <Text style={styles.joinText}>Create meeting</Text>
        )}
      </Pressable>
    </View>
  );
}

export default function LiveClassesScreen() {
  const { user } = useAuth();
  const isAdmin = user?.role === "admin";
  const [classes, setClasses] = useState<LiveClass[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  // ticks every 30s so Join buttons enable themselves on time
  const [now, setNow] = useState(() => Date.now());

  const load = useCallback(async () => {
    try {
      const list = await fetchLiveClasses();
      setClasses(list);
      setError(null);
      setNow(Date.now());
    } catch (err) {
      setError(
        err instanceof TypeError
          ? "Network error — check your connection."
          : err instanceof Error
            ? err.message
            : "Could not load live classes.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, [load]);

  const confirmDelete = (item: LiveClass) => {
    Alert.alert("Delete class?", `"${item.title}" will also be deleted in Zoom.`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: async () => {
          setDeletingId(item._id);
          try {
            await deleteLiveClass(item._id);
            await load();
          } catch (err) {
            Alert.alert(
              "Could not delete",
              err instanceof Error ? err.message : "Please try again.",
            );
          } finally {
            setDeletingId(null);
          }
        },
      },
    ]);
  };

  if (loading) return <LoadingView label="Loading live classes..." />;

  if (error) {
    return <ErrorState message={error} onRetry={() => void load()} />;
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Live Classes"
        subtitle={isAdmin ? "Schedule and host Zoom classes" : "Join scheduled live sessions"}
      />

      <FlatList
        data={classes}
        keyExtractor={(item) => item._id}
        contentContainerStyle={{ padding: 16, gap: 12 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          isAdmin ? <CreateMeetingForm onCreated={() => void load()} /> : undefined
        }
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
            emoji="🎥"
            title="No live classes"
            message="Nothing scheduled right now — check back soon!"
          />
        }
        renderItem={({ item }) => {
          const upcoming =
            new Date(item.scheduledAt).getTime() > now &&
            item.status === "scheduled";
          const isLive = item.status === "live";
          const joinable = canJoinLiveClass(item, isAdmin, now);
          const notOpenYet =
            !joinable &&
            item.hasMeeting &&
            item.status !== "cancelled" &&
            now < new Date(item.joinOpensAt).getTime();
          return (
            <View style={styles.card}>
              <View style={styles.chipRow}>
                {isLive ? (
                  <View style={[styles.chip, styles.chipLive]}>
                    <Text style={styles.chipLiveText}>● LIVE NOW</Text>
                  </View>
                ) : upcoming ? (
                  <View style={[styles.chip, styles.chipUpcoming]}>
                    <Text style={styles.chipUpcomingText}>UPCOMING</Text>
                  </View>
                ) : item.status === "cancelled" ? (
                  <View style={[styles.chip, styles.chipLive]}>
                    <Text style={styles.chipLiveText}>CANCELLED</Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.title}>{item.title}</Text>
              {item.description ? (
                <Text style={styles.description} numberOfLines={2}>
                  {item.description}
                </Text>
              ) : null}
              <Text style={styles.meta}>
                🗓 {formatWhen(item.scheduledAt)} · ⏱ {item.durationMinutes} min
                {item.courseIds?.length ? " · 🎓 Course class" : " · Free"}
                {isAdmin && !item.hasMeeting ? " · no Zoom meeting" : ""}
              </Text>
              <View style={styles.buttonRow}>
                {item.hasMeeting && item.status !== "cancelled" ? (
                  <Pressable
                    style={({ pressed }) => [
                      styles.joinButton,
                      !joinable && styles.joinButtonMuted,
                      pressed && joinable && styles.joinPressed,
                    ]}
                    onPress={() => openMeeting(item)}
                    disabled={!joinable}
                  >
                    <Text style={styles.joinText}>
                      {isAdmin
                        ? "Start as host"
                        : joinable
                          ? isLive
                            ? "Join Live"
                            : "Join Class"
                          : notOpenYet
                            ? "Opens 15 min before"
                            : "Ended"}
                    </Text>
                  </Pressable>
                ) : null}
                {isAdmin ? (
                  <Pressable
                    style={({ pressed }) => [styles.deleteButton, pressed && styles.joinPressed]}
                    onPress={() => confirmDelete(item)}
                    disabled={deletingId === item._id}
                  >
                    <Text style={styles.deleteText}>
                      {deletingId === item._id ? "Deleting…" : "Delete"}
                    </Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  flex: { flex: 1 },
  formCard: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 15,
    gap: 10,
    marginBottom: 4,
  },
  formTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 15,
    color: Colors.textPrimary,
  },
  formLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: Colors.textPrimary,
  },
  optionRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  option: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: Colors.chipBackground,
  },
  optionActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  optionText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13,
    color: Colors.textPrimary,
  },
  optionTextActive: {
    color: "#FFFFFF",
  },
  formRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontFamily: "Nunito_400Regular",
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: Colors.chipBackground,
  },
  inputText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  durationInput: {
    width: 76,
    textAlign: "center",
  },
  card: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 15,
    gap: 7,
  },
  chipRow: {
    flexDirection: "row",
    gap: 6,
    minHeight: 18,
  },
  chip: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  chipLive: {
    backgroundColor: "#FEE2E2",
  },
  chipLiveText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 9.5,
    color: "#DC2626",
  },
  chipUpcoming: {
    backgroundColor: "#DBEAFE",
  },
  chipUpcomingText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 9.5,
    color: Colors.primaryDark,
  },
  title: {
    fontFamily: "Raleway_700Bold",
    fontSize: 16,
    lineHeight: 21,
    color: Colors.textPrimary,
  },
  description: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13,
    lineHeight: 18,
    color: Colors.textMuted,
  },
  meta: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: Colors.textMuted,
  },
  buttonRow: {
    flexDirection: "row",
    gap: 8,
    marginTop: 4,
  },
  joinButton: {
    alignSelf: "flex-start",
    alignItems: "center",
    backgroundColor: Colors.primary,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  joinButtonMuted: {
    backgroundColor: "#94A3B8",
  },
  joinPressed: {
    opacity: 0.85,
  },
  joinText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: "#FFFFFF",
  },
  deleteButton: {
    backgroundColor: Colors.dangerSoft,
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  deleteText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: Colors.danger,
  },
});
