import ScreenHeader from "@components/common/screen.header";
import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import { Colors } from "@constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Routine, RoutineEntry, fetchRoutines } from "@utils/api";

type Tab = "class" | "study";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function to12h(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function nowHHMM(): string {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

export default function RoutineScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  // refreshed on focus so "Today" / "NOW" stay right if the screen stays open
  const [clock, setClock] = useState(() => ({ today: new Date().getDay(), now: nowHHMM() }));
  const { today, now } = clock;

  const [routines, setRoutines] = useState<Routine[]>([]);
  const [tab, setTab] = useState<Tab>("class");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [day, setDay] = useState(() => new Date().getDay());
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setRoutines(await fetchRoutines());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load routines.");
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setClock({ today: new Date().getDay(), now: nowHHMM() });
      void load();
    }, [load]),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const ofTab = routines.filter((r) => r.type === tab);
  const routine = ofTab.find((r) => r._id === selectedId) ?? ofTab[0] ?? null;
  const entries: RoutineEntry[] = routine?.entries.filter((e) => e.day === day) ?? [];
  const daysWithRows = new Set(routine?.entries.map((e) => e.day) ?? []);

  const openFile = () => {
    if (!routine?.file?.url) return;
    router.push({
      pathname: "/(routes)/doc-viewer",
      params: { url: routine.file.url, title: routine.title },
    });
  };

  const renderBody = () => {
    if (loading) return <LoadingView label="Loading routines..." />;
    if (error && routines.length === 0) {
      return <ErrorState message={error} onRetry={() => void load()} />;
    }
    if (!routine) {
      return (
        <EmptyState
          emoji={tab === "class" ? "🗓️" : "📚"}
          title={tab === "class" ? "No class routine yet" : "No study routine yet"}
          message="Your teachers will publish it here soon."
        />
      );
    }

    return (
      <>
        {/* several routines of one type (e.g. different batches) */}
        {ofTab.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.pills}>
            {ofTab.map((r) => (
              <Pressable
                key={r._id}
                onPress={() => setSelectedId(r._id)}
                style={[styles.pill, r._id === routine._id && styles.pillActive]}
              >
                <Text style={[styles.pillText, r._id === routine._id && styles.pillTextActive]} numberOfLines={1}>
                  {r.title}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}

        <View style={styles.titleCard}>
          <Text style={styles.routineTitle}>{routine.title}</Text>
          {routine.description ? <Text style={styles.routineDesc}>{routine.description}</Text> : null}
          {routine.file?.url ? (
            <Pressable style={styles.fileButton} onPress={openFile}>
              <Ionicons
                name={routine.file.mimeType === "application/pdf" ? "document-text" : "image"}
                size={18}
                color={Colors.primaryDark}
              />
              <Text style={styles.fileText}>
                View full routine ({routine.file.mimeType === "application/pdf" ? "PDF" : "image"})
              </Text>
              <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
            </Pressable>
          ) : null}
        </View>

        {routine.entries.length > 0 ? (
          <>
            <View style={styles.days}>
              {DAYS.map((label, i) => (
                <Pressable
                  key={label}
                  onPress={() => setDay(i)}
                  style={[styles.day, day === i && styles.dayActive]}
                  accessibilityLabel={DAY_NAMES[i]}
                >
                  <Text style={[styles.dayText, day === i && styles.dayTextActive]}>{label}</Text>
                  <View
                    style={[
                      styles.dayDot,
                      { backgroundColor: daysWithRows.has(i) ? (day === i ? "#FFFFFF" : Colors.primary) : "transparent" },
                    ]}
                  />
                  {i === today ? <Text style={[styles.todayTag, day === i && styles.dayTextActive]}>Today</Text> : null}
                </Pressable>
              ))}
            </View>

            <Text style={styles.dayHeading}>{DAY_NAMES[day]}</Text>
            {entries.length === 0 ? (
              <Text style={styles.empty}>
                {tab === "class" ? "No classes on this day." : "Nothing planned for this day."}
              </Text>
            ) : (
              entries.map((e, i) => {
                const live = day === today && e.startTime <= now && now < e.endTime;
                const done = day === today && e.endTime <= now;
                return (
                  <View key={`${e.startTime}-${i}`} style={[styles.slot, live && styles.slotLive, done && styles.slotDone]}>
                    <View style={styles.slotTime}>
                      <Text style={styles.slotStart}>{to12h(e.startTime)}</Text>
                      <Text style={styles.slotEnd}>{to12h(e.endTime)}</Text>
                    </View>
                    <View style={[styles.slotBar, { backgroundColor: tab === "class" ? Colors.primary : Colors.success }]} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={styles.slotTitleRow}>
                        <Text style={styles.slotSubject} numberOfLines={1}>{e.subject}</Text>
                        {live ? (
                          <View style={styles.liveBadge}>
                            <Text style={styles.liveText}>NOW</Text>
                          </View>
                        ) : null}
                      </View>
                      {e.teacher ? (
                        <View style={styles.metaRow}>
                          <Ionicons
                            name={tab === "class" ? "person-outline" : "bookmark-outline"}
                            size={13}
                            color={Colors.textMuted}
                          />
                          <Text style={styles.slotMeta} numberOfLines={1}>{e.teacher}</Text>
                        </View>
                      ) : null}
                      {e.note ? <Text style={styles.slotNote} numberOfLines={2}>{e.note}</Text> : null}
                    </View>
                  </View>
                );
              })
            )}
          </>
        ) : null}
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Routine" subtitle="Class times & study plan" onBack={() => router.back()} />
      <View style={styles.tabs}>
        {(["class", "study"] as Tab[]).map((t) => (
          <Pressable
            key={t}
            onPress={() => {
              setTab(t);
              setSelectedId(null);
            }}
            style={[styles.tab, tab === t && styles.tabActive]}
          >
            <Ionicons
              name={t === "class" ? "school" : "book"}
              size={16}
              color={tab === t ? "#FFFFFF" : Colors.primaryDark}
            />
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t === "class" ? "Class Routine" : "Study Routine"}
            </Text>
          </Pressable>
        ))}
      </View>
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.primary} />}
      >
        {renderBody()}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.softBackground },
  tabs: {
    flexDirection: "row",
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 8,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  tabActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  tabText: { fontFamily: "Nunito_700Bold", fontSize: 14, color: Colors.primaryDark },
  tabTextActive: { color: "#FFFFFF" },
  content: { padding: 16, gap: 12 },
  pills: { gap: 8 },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    maxWidth: 220,
  },
  pillActive: { borderColor: Colors.primary, backgroundColor: "#EEF6FF" },
  pillText: { fontFamily: "Nunito_600SemiBold", fontSize: 13, color: Colors.textPrimary },
  pillTextActive: { color: Colors.primaryDark },
  titleCard: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 14,
    gap: 6,
  },
  routineTitle: { fontFamily: "Raleway_700Bold", fontSize: 16, color: Colors.textPrimary },
  routineDesc: { fontFamily: "Nunito_400Regular", fontSize: 13, color: Colors.textMuted },
  fileButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 4,
    padding: 11,
    borderRadius: 12,
    backgroundColor: Colors.chipBackground,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  fileText: { flex: 1, fontFamily: "Nunito_700Bold", fontSize: 13.5, color: Colors.primaryDark },
  days: { flexDirection: "row", gap: 6 },
  day: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 3,
  },
  dayActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  dayText: { fontFamily: "Nunito_700Bold", fontSize: 12.5, color: Colors.textPrimary },
  dayTextActive: { color: "#FFFFFF" },
  dayDot: { width: 5, height: 5, borderRadius: 3 },
  todayTag: { fontFamily: "Nunito_600SemiBold", fontSize: 9.5, color: Colors.primaryDark },
  dayHeading: { fontFamily: "Raleway_700Bold", fontSize: 15, color: Colors.textPrimary, marginTop: 4 },
  empty: { fontFamily: "Nunito_400Regular", fontSize: 13.5, color: Colors.textMuted },
  slot: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
  },
  slotLive: { borderColor: Colors.primary, backgroundColor: "#EEF6FF" },
  slotDone: { opacity: 0.6 },
  slotTime: { width: 68 },
  slotStart: { fontFamily: "Nunito_700Bold", fontSize: 13, color: Colors.textPrimary },
  slotEnd: { fontFamily: "Nunito_400Regular", fontSize: 12, color: Colors.textMuted },
  slotBar: { width: 3, alignSelf: "stretch", borderRadius: 2 },
  slotTitleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  slotSubject: { flexShrink: 1, fontFamily: "Nunito_700Bold", fontSize: 14.5, color: Colors.textPrimary },
  liveBadge: { backgroundColor: Colors.accent, borderRadius: 6, paddingHorizontal: 6, paddingVertical: 1 },
  liveText: { fontFamily: "Nunito_700Bold", fontSize: 10, color: "#FFFFFF" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 4 },
  slotMeta: { fontFamily: "Nunito_600SemiBold", fontSize: 12.5, color: Colors.textMuted },
  slotNote: { fontFamily: "Nunito_400Regular", fontSize: 12, color: Colors.textMuted },
});
