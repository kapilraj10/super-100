import ScreenHeader from "@components/common/screen.header";
import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import { Colors } from "@constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { useFocusEffect, useRouter } from "expo-router";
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

import { Routine, RoutineEntry, fetchRoutines } from "@utils/api";

type Tab = "class" | "study";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function to12h(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

function formatGap(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

// stable per-subject accent so the same subject keeps its colour all week
const SUBJECT_COLORS = ["#1597D4", "#059669", "#7C3AED", "#E8590C", "#0E9AA7", "#D6336C", "#B7791F"];
function subjectColor(subject: string): string {
  let hash = 0;
  for (const ch of subject.toLowerCase()) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return SUBJECT_COLORS[hash % SUBJECT_COLORS.length];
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

  // keep "NOW" / "Up next" current while the screen stays open
  useEffect(() => {
    const timer = setInterval(
      () => setClock({ today: new Date().getDay(), now: nowHHMM() }),
      60000,
    );
    return () => clearInterval(timer);
  }, []);

  const onRefresh = async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  };

  const ofTab = routines.filter((r) => r.type === tab);
  const routine = ofTab.find((r) => r._id === selectedId) ?? ofTab[0] ?? null;
  const byStart = (a: RoutineEntry, b: RoutineEntry) => a.startTime.localeCompare(b.startTime);
  const entries: RoutineEntry[] = routine?.entries.filter((e) => e.day === day).sort(byStart) ?? [];
  const countByDay = DAYS.map((_, i) => routine?.entries.filter((e) => e.day === i).length ?? 0);
  const todayEntries = routine?.entries.filter((e) => e.day === today).sort(byStart) ?? [];
  const current = todayEntries.find((e) => e.startTime <= now && now < e.endTime);
  const upNext = todayEntries.find((e) => e.startTime > now);
  const noun = tab === "class" ? "class" : "session";

  const openFile = () => {
    if (!routine?.file?.url) return;
    router.push({
      pathname: "/(routes)/doc-viewer",
      params: { url: routine.file.url, title: routine.title },
    });
  };

  const renderHighlight = () => {
    if (!routine || routine.entries.length === 0) return null;
    if (current) {
      return (
        <View style={styles.highlight}>
          <View style={styles.highlightIcon}>
            <Ionicons name="radio-button-on" size={18} color="#FFFFFF" />
          </View>
          <View style={styles.flex}>
            <Text style={styles.highlightLabel}>HAPPENING NOW</Text>
            <Text style={styles.highlightTitle} numberOfLines={1}>{current.subject}</Text>
            <Text style={styles.highlightMeta}>
              Until {to12h(current.endTime)} · {formatGap(toMinutes(current.endTime) - toMinutes(now))} left
            </Text>
          </View>
        </View>
      );
    }
    if (upNext) {
      return (
        <View style={styles.highlight}>
          <View style={styles.highlightIcon}>
            <Ionicons name="time" size={18} color="#FFFFFF" />
          </View>
          <View style={styles.flex}>
            <Text style={styles.highlightLabel}>UP NEXT TODAY</Text>
            <Text style={styles.highlightTitle} numberOfLines={1}>{upNext.subject}</Text>
            <Text style={styles.highlightMeta}>
              {to12h(upNext.startTime)} · starts in {formatGap(toMinutes(upNext.startTime) - toMinutes(now))}
            </Text>
          </View>
        </View>
      );
    }
    return (
      <View style={styles.highlight}>
        <View style={styles.highlightIcon}>
          <Ionicons name={todayEntries.length ? "checkmark-done" : "cafe"} size={18} color="#FFFFFF" />
        </View>
        <View style={styles.flex}>
          <Text style={styles.highlightLabel}>TODAY</Text>
          <Text style={styles.highlightTitle}>
            {todayEntries.length ? `All ${todayEntries.length} done for today 🎉` : `No ${noun}s today`}
          </Text>
        </View>
      </View>
    );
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

        <LinearGradient
          colors={tab === "class" ? Colors.gradient : ["#22A06B", Colors.success]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={styles.hero}
        >
          <View style={styles.heroBubble} />
          <Text style={styles.heroKicker}>{tab === "class" ? "CLASS ROUTINE" : "STUDY ROUTINE"}</Text>
          <Text style={styles.heroTitle}>{routine.title}</Text>
          {routine.description ? <Text style={styles.heroDesc}>{routine.description}</Text> : null}

          {renderHighlight()}

          {routine.file?.url ? (
            <Pressable style={({ pressed }) => [styles.fileButton, pressed && styles.pressed]} onPress={openFile}>
              <Ionicons
                name={routine.file.mimeType === "application/pdf" ? "document-text" : "image"}
                size={17}
                color="#FFFFFF"
              />
              <Text style={styles.fileText}>
                View full routine ({routine.file.mimeType === "application/pdf" ? "PDF" : "image"})
              </Text>
              <Ionicons name="chevron-forward" size={16} color="#FFFFFF" />
            </Pressable>
          ) : null}
        </LinearGradient>

        {routine.entries.length > 0 ? (
          <>
            <View style={styles.days}>
              {DAYS.map((label, i) => {
                const active = day === i;
                const count = countByDay[i];
                return (
                  <Pressable
                    key={label}
                    onPress={() => setDay(i)}
                    style={[styles.day, i === today && styles.dayToday, active && styles.dayActive]}
                    accessibilityLabel={`${DAY_NAMES[i]}, ${count} ${noun}${count === 1 ? "" : "s"}`}
                  >
                    <Text style={[styles.dayText, active && styles.dayTextActive]}>{label}</Text>
                    <View style={[styles.dayCount, active && styles.dayCountActive, count === 0 && styles.dayCountEmpty]}>
                      <Text style={[styles.dayCountText, active && styles.dayCountTextActive]}>
                        {count || "–"}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.dayHeadingRow}>
              <Text style={styles.dayHeading}>
                {day === today ? "Today" : DAY_NAMES[day]}
              </Text>
              <Text style={styles.dayHeadingMeta}>
                {entries.length} {noun}
                {entries.length === 1 ? "" : "s"}
              </Text>
            </View>

            {entries.length === 0 ? (
              <View style={styles.emptyDay}>
                <Ionicons name="sunny-outline" size={28} color={Colors.primary} />
                <Text style={styles.emptyTitle}>Free day</Text>
                <Text style={styles.empty}>
                  {tab === "class" ? "No classes on this day." : "Nothing planned for this day."}
                </Text>
              </View>
            ) : (
              <View>
                {entries.map((e, i) => {
                  const live = day === today && e.startTime <= now && now < e.endTime;
                  const done = day === today && e.endTime <= now;
                  const color = subjectColor(e.subject);
                  const last = i === entries.length - 1;
                  return (
                    <View key={`${e.startTime}-${i}`} style={styles.row}>
                      <View style={styles.timeCol}>
                        <Text style={[styles.slotStart, done && styles.doneText]}>{to12h(e.startTime)}</Text>
                        <Text style={styles.slotEnd}>{to12h(e.endTime)}</Text>
                      </View>

                      <View style={styles.rail}>
                        <View
                          style={[
                            styles.node,
                            { borderColor: done ? Colors.dotInactive : color },
                            (live || done) && { backgroundColor: done ? Colors.dotInactive : color },
                          ]}
                        >
                          {done ? <Ionicons name="checkmark" size={9} color="#FFFFFF" /> : null}
                        </View>
                        {!last ? <View style={styles.railLine} /> : null}
                      </View>

                      <View
                        style={[
                          styles.card,
                          { borderLeftColor: color },
                          live && [styles.cardLive, { borderColor: color }],
                          done && styles.cardDone,
                        ]}
                      >
                        <View style={styles.cardTop}>
                          <Text style={styles.slotSubject} numberOfLines={1}>{e.subject}</Text>
                          {live ? (
                            <View style={styles.liveBadge}>
                              <View style={styles.liveDot} />
                              <Text style={styles.liveText}>NOW</Text>
                            </View>
                          ) : (
                            <View style={[styles.durationChip, { backgroundColor: `${color}14` }]}>
                              <Text style={[styles.durationText, { color }]}>
                                {formatGap(toMinutes(e.endTime) - toMinutes(e.startTime))}
                              </Text>
                            </View>
                          )}
                        </View>
                        {e.teacher ? (
                          <View style={styles.metaRow}>
                            <Ionicons
                              name={tab === "class" ? "person-circle-outline" : "bookmark-outline"}
                              size={15}
                              color={Colors.textMuted}
                            />
                            <Text style={styles.slotMeta} numberOfLines={1}>{e.teacher}</Text>
                          </View>
                        ) : null}
                        {e.note ? (
                          <View style={styles.noteBox}>
                            <Text style={styles.slotNote} numberOfLines={3}>{e.note}</Text>
                          </View>
                        ) : null}
                      </View>
                    </View>
                  );
                })}
              </View>
            )}
          </>
        ) : null}
      </>
    );
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader title="Routine" subtitle="Class times & study plan" onBack={() => router.back()} />
      <View style={styles.tabsWrap}>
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
                color={tab === t ? Colors.primaryDark : Colors.textMuted}
              />
              <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
                {t === "class" ? "Class Routine" : "Study Routine"}
              </Text>
            </Pressable>
          ))}
        </View>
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
  flex: { flex: 1 },
  pressed: { opacity: 0.8 },

  // segmented tabs
  tabsWrap: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: 8 },
  tabs: {
    flexDirection: "row",
    padding: 4,
    borderRadius: 16,
    backgroundColor: "#EEF8FE",
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 12,
  },
  tabActive: {
    backgroundColor: Colors.background,
    shadowColor: Colors.primaryDeep,
    shadowOpacity: 0.08,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  tabText: { fontFamily: "Nunito_700Bold", fontSize: 14, color: Colors.textMuted },
  tabTextActive: { color: Colors.primaryDark },

  content: { padding: 16, gap: 14 },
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
  pillActive: { borderColor: Colors.primary, backgroundColor: "#EEF8FE" },
  pillText: { fontFamily: "Nunito_600SemiBold", fontSize: 13, color: Colors.textPrimary },
  pillTextActive: { color: Colors.primaryDark },

  // hero card
  hero: { borderRadius: 20, padding: 16, gap: 6, overflow: "hidden" },
  heroBubble: {
    position: "absolute",
    width: 160,
    height: 160,
    borderRadius: 80,
    backgroundColor: "rgba(255,255,255,0.08)",
    top: -50,
    right: -40,
  },
  heroKicker: { fontFamily: "Nunito_700Bold", fontSize: 11, letterSpacing: 1, color: "rgba(255,255,255,0.8)" },
  heroTitle: { fontFamily: "Raleway_700Bold", fontSize: 19, color: "#FFFFFF" },
  heroDesc: { fontFamily: "Nunito_400Regular", fontSize: 13, lineHeight: 18, color: "rgba(255,255,255,0.88)" },
  highlight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 8,
    padding: 12,
    borderRadius: 14,
    backgroundColor: "rgba(255,255,255,0.16)",
  },
  highlightIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(255,255,255,0.22)",
  },
  highlightLabel: { fontFamily: "Nunito_700Bold", fontSize: 10, letterSpacing: 0.8, color: "rgba(255,255,255,0.8)" },
  highlightTitle: { fontFamily: "Nunito_700Bold", fontSize: 15, color: "#FFFFFF" },
  highlightMeta: { fontFamily: "Nunito_600SemiBold", fontSize: 12, color: "rgba(255,255,255,0.88)" },
  fileButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.35)",
  },
  fileText: { flex: 1, fontFamily: "Nunito_700Bold", fontSize: 13.5, color: "#FFFFFF" },

  // day strip
  days: { flexDirection: "row", gap: 6 },
  day: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 9,
    borderRadius: 14,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 5,
  },
  dayToday: { borderColor: Colors.primary, borderWidth: 1.5 },
  dayActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  dayText: { fontFamily: "Nunito_700Bold", fontSize: 12, color: Colors.textPrimary },
  dayTextActive: { color: "#FFFFFF" },
  dayCount: {
    minWidth: 20,
    height: 20,
    paddingHorizontal: 4,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EEF8FE",
  },
  dayCountActive: { backgroundColor: "rgba(255,255,255,0.25)" },
  dayCountEmpty: { backgroundColor: "transparent" },
  dayCountText: { fontFamily: "Nunito_700Bold", fontSize: 11, color: Colors.primaryDark },
  dayCountTextActive: { color: "#FFFFFF" },

  dayHeadingRow: { flexDirection: "row", alignItems: "baseline", justifyContent: "space-between", marginTop: 2 },
  dayHeading: { fontFamily: "Raleway_700Bold", fontSize: 17, color: Colors.textPrimary },
  dayHeadingMeta: { fontFamily: "Nunito_600SemiBold", fontSize: 12.5, color: Colors.textMuted },

  emptyDay: {
    alignItems: "center",
    gap: 4,
    paddingVertical: 28,
    borderRadius: 16,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  emptyTitle: { fontFamily: "Raleway_700Bold", fontSize: 15, color: Colors.textPrimary },
  empty: { fontFamily: "Nunito_400Regular", fontSize: 13.5, color: Colors.textMuted },

  // timeline
  row: { flexDirection: "row", alignItems: "stretch" },
  timeCol: { width: 64, paddingTop: 12, alignItems: "flex-end" },
  slotStart: { fontFamily: "Nunito_700Bold", fontSize: 12.5, color: Colors.textPrimary },
  slotEnd: { fontFamily: "Nunito_400Regular", fontSize: 11.5, color: Colors.textMuted, marginTop: 1 },
  doneText: { color: Colors.textMuted },
  rail: { width: 28, alignItems: "center" },
  node: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 2.5,
    marginTop: 14,
    backgroundColor: Colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  railLine: { flex: 1, width: 2, marginTop: 2, backgroundColor: Colors.border },
  card: {
    flex: 1,
    gap: 5,
    marginBottom: 12,
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderLeftWidth: 4,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    shadowColor: Colors.primaryDeep,
    shadowOpacity: 0.04,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
    elevation: 1,
  },
  cardLive: { backgroundColor: "#F4F9FF", borderWidth: 1.5, borderLeftWidth: 4, elevation: 3, shadowOpacity: 0.1 },
  cardDone: { opacity: 0.55 },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 8 },
  slotSubject: { flex: 1, fontFamily: "Nunito_700Bold", fontSize: 15, color: Colors.textPrimary },
  durationChip: { borderRadius: 8, paddingHorizontal: 7, paddingVertical: 2 },
  durationText: { fontFamily: "Nunito_700Bold", fontSize: 11 },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.accent,
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: "#FFFFFF" },
  liveText: { fontFamily: "Nunito_700Bold", fontSize: 10.5, color: "#FFFFFF" },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  slotMeta: { flex: 1, fontFamily: "Nunito_600SemiBold", fontSize: 12.5, color: Colors.textMuted },
  noteBox: { borderRadius: 10, backgroundColor: Colors.softBackground, paddingHorizontal: 9, paddingVertical: 6 },
  slotNote: { fontFamily: "Nunito_400Regular", fontSize: 12, lineHeight: 17, color: Colors.textMuted },
});
