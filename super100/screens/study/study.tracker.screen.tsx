import { FormBanner } from "@components/auth/auth.shell";
import ScreenHeader from "@components/common/screen.header";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  AppState,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  StudySession,
  fetchMyStudySessions,
  logStudySession,
} from "@utils/api";
import {
  StudyTimerState,
  getStudyTimer,
  saveStudyTimer,
  studyTimerElapsedMs,
} from "@utils/storage";

type Mode = "app" | "manual";

const MIN_SECONDS = 60;
const QUICK_DURATIONS = [30, 60, 90, 120];
const BACKDATE_DAYS = 7;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  return `${pad(Math.floor(total / 3600))}:${pad(Math.floor((total % 3600) / 60))}:${pad(total % 60)}`;
}

function formatDuration(seconds: number): string {
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

// the phone's local calendar day, which is what the student means by "today"
function localDateKey(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function dateChipLabel(daysAgo: number): string {
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric" });
}

function errorText(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export default function StudyTrackerScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const params = useLocalSearchParams<{ mode?: string }>();
  const [mode, setMode] = useState<Mode>(params.mode === "manual" ? "manual" : "app");
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(null);

  // stopwatch
  const [timer, setTimer] = useState<StudyTimerState | null>(null);
  const [timerSubject, setTimerSubject] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const [savingTimer, setSavingTimer] = useState(false);

  // manual entry
  const [manualSubject, setManualSubject] = useState("");
  const [daysAgo, setDaysAgo] = useState(0);
  const [hours, setHours] = useState("");
  const [minutes, setMinutes] = useState("");
  const [note, setNote] = useState("");
  const [savingManual, setSavingManual] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      setSessions(await fetchMyStudySessions());
    } catch {
      // list is optional — the trackers still work offline
    }
  }, []);

  // restore a timer that was running before the app was closed
  useFocusEffect(
    useCallback(() => {
      void getStudyTimer().then((saved) => {
        setTimer(saved);
        if (saved) setTimerSubject(saved.subject);
      });
      void loadSessions();
    }, [loadSessions]),
  );

  const running = timer?.runningSince != null;

  // tick only to repaint; the elapsed time is derived from stored timestamps
  useEffect(() => {
    if (!running) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") setNow(Date.now());
    });
    return () => {
      clearInterval(tick);
      sub.remove();
    };
  }, [running]);

  const updateTimer = async (next: StudyTimerState | null) => {
    setTimer(next);
    await saveStudyTimer(next);
  };

  const elapsedMs = timer ? studyTimerElapsedMs(timer, now) : 0;

  const startTimer = () => {
    setBanner(null);
    const startedAt = Date.now();
    setNow(startedAt);
    void updateTimer({
      sessionStartedAt: new Date(startedAt).toISOString(),
      runningSince: startedAt,
      accumulatedMs: 0,
      subject: timerSubject.trim(),
    });
  };

  // returns the paused state so callers don't read a stale `timer`
  const pauseTimer = (): StudyTimerState | null => {
    if (!timer) return null;
    if (timer.runningSince === null) return timer;
    const paused = {
      ...timer,
      accumulatedMs: studyTimerElapsedMs(timer),
      runningSince: null,
    };
    void updateTimer(paused);
    return paused;
  };

  const resumeTimer = (from: StudyTimerState | null = timer) => {
    if (!from) return;
    const at = Date.now();
    setNow(at);
    void updateTimer({ ...from, runningSince: at });
  };

  const discardTimer = () => {
    Alert.alert("Discard this session?", "The time on the stopwatch will not be saved.", [
      { text: "Keep", style: "cancel" },
      { text: "Discard", style: "destructive", onPress: () => void updateTimer(null) },
    ]);
  };

  const saveTimer = async (paused: StudyTimerState) => {
    const seconds = Math.floor(studyTimerElapsedMs(paused) / 1000);
    setSavingTimer(true);
    try {
      await logStudySession({
        mode: "app",
        durationSeconds: seconds,
        subject: timerSubject.trim(),
        startedAt: paused.sessionStartedAt,
      });
      await updateTimer(null);
      setTimerSubject("");
      setBanner({ tone: "success", message: `Saved ${formatDuration(seconds)} of study. Great work!` });
      void loadSessions();
    } catch (error) {
      setBanner({ tone: "error", message: errorText(error, "Could not save. Your timer is kept — try again.") });
    } finally {
      setSavingTimer(false);
    }
  };

  const stopTimer = () => {
    const wasRunning = running;
    const paused = pauseTimer();
    if (!paused) return;
    const keepGoing = () => {
      if (wasRunning) resumeTimer(paused);
    };
    const ms = studyTimerElapsedMs(paused);
    if (ms < MIN_SECONDS * 1000) {
      Alert.alert("Too short", "Study for at least 1 minute before saving.", [
        { text: "OK", onPress: keepGoing },
      ]);
      return;
    }
    Alert.alert(
      "Finish studying?",
      `Save ${formatClock(ms)} to your study time?`,
      [
        { text: "Keep going", style: "cancel", onPress: keepGoing },
        { text: "Save", onPress: () => void saveTimer(paused) },
      ],
      { cancelable: true, onDismiss: keepGoing },
    );
  };

  const manualSeconds =
    (Number.parseInt(hours || "0", 10) || 0) * 3600 +
    (Number.parseInt(minutes || "0", 10) || 0) * 60;

  const saveManual = async () => {
    setBanner(null);
    if (manualSeconds < MIN_SECONDS) {
      setBanner({ tone: "error", message: "Enter how long you studied (at least 1 minute)." });
      return;
    }
    setSavingManual(true);
    try {
      await logStudySession({
        mode: "manual",
        durationSeconds: manualSeconds,
        subject: manualSubject.trim(),
        note: note.trim(),
        date: localDateKey(daysAgo),
      });
      setBanner({ tone: "success", message: `Added ${formatDuration(manualSeconds)} of study.` });
      setHours("");
      setMinutes("");
      setNote("");
      setManualSubject("");
      setDaysAgo(0);
      void loadSessions();
    } catch (error) {
      setBanner({ tone: "error", message: errorText(error, "Could not save. Please try again.") });
    } finally {
      setSavingManual(false);
    }
  };

  const todayKey = localDateKey(0);
  const todaySeconds = sessions
    .filter((s) => s.date === todayKey)
    .reduce((sum, s) => sum + s.durationSeconds, 0);

  return (
    <KeyboardAvoidingView style={styles.screen} behavior="padding">
      <ScreenHeader
        title="Study Tracker"
        subtitle={todaySeconds > 0 ? `Today: ${formatDuration(todaySeconds)} self-study` : "Track how long you study"}
        onBack={() => router.back()}
      />
      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 32 }]}
        keyboardShouldPersistTaps="handled"
      >
        {/* mode buttons */}
        <View style={styles.modeRow}>
          <ModeButton
            active={mode === "app"}
            icon="stopwatch"
            title="Learn with Super100"
            detail={timer ? (running ? "Timer running" : "Timer paused") : "Start a stopwatch"}
            onPress={() => setMode("app")}
          />
          <ModeButton
            active={mode === "manual"}
            icon="create"
            title="Learn without Super100"
            detail="Add time by hand"
            onPress={() => setMode("manual")}
          />
        </View>

        {banner ? <FormBanner tone={banner.tone} message={banner.message} /> : null}

        {mode === "app" ? (
          <View style={styles.card}>
            <Text style={styles.label}>What are you studying?</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Physics — Kinematics"
              placeholderTextColor="#8FA3BA"
              value={timerSubject}
              maxLength={80}
              onChangeText={(value) => {
                setTimerSubject(value);
                if (timer) void updateTimer({ ...timer, subject: value.trim() });
              }}
            />

            <View style={styles.clockWrap}>
              <Text allowFontScaling={false} style={styles.clock}>
                {formatClock(elapsedMs)}
              </Text>
              <View style={styles.clockStatus}>
                <View style={[styles.statusDot, { backgroundColor: running ? Colors.success : timer ? Colors.warning : Colors.dotInactive }]} />
                <Text style={styles.clockStatusText}>
                  {running
                    ? "Running — keeps counting even if you close the app"
                    : timer
                      ? "Paused"
                      : "Ready when you are"}
                </Text>
              </View>
            </View>

            {!timer ? (
              <PrimaryButton label="Start studying" onPress={startTimer} />
            ) : (
              <>
                <View style={styles.timerButtons}>
                  <SecondaryButton
                    icon={running ? "pause" : "play"}
                    label={running ? "Pause" : "Resume"}
                    onPress={running ? () => void pauseTimer() : () => resumeTimer()}
                  />
                  <SecondaryButton icon="trash-outline" label="Discard" tone="danger" onPress={discardTimer} />
                </View>
                <PrimaryButton label="Stop & save" onPress={stopTimer} loading={savingTimer} />
              </>
            )}
          </View>
        ) : (
          <View style={styles.card}>
            <Text style={styles.label}>What did you study?</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Chemistry notes, coaching class"
              placeholderTextColor="#8FA3BA"
              value={manualSubject}
              maxLength={80}
              onChangeText={setManualSubject}
            />

            <Text style={styles.label}>When?</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {Array.from({ length: BACKDATE_DAYS }, (_, i) => (
                <Chip key={i} label={dateChipLabel(i)} active={daysAgo === i} onPress={() => setDaysAgo(i)} />
              ))}
            </ScrollView>

            <Text style={styles.label}>How long did you study?</Text>
            <View style={styles.durationRow}>
              <View style={styles.durationField}>
                <TextInput
                  style={[styles.input, styles.durationInput]}
                  keyboardType="number-pad"
                  placeholder="0"
                  placeholderTextColor="#8FA3BA"
                  maxLength={2}
                  value={hours}
                  onChangeText={(v) => setHours(v.replace(/[^0-9]/g, ""))}
                />
                <Text style={styles.durationUnit}>hours</Text>
              </View>
              <View style={styles.durationField}>
                <TextInput
                  style={[styles.input, styles.durationInput]}
                  keyboardType="number-pad"
                  placeholder="0"
                  placeholderTextColor="#8FA3BA"
                  maxLength={2}
                  value={minutes}
                  onChangeText={(v) => {
                    const clean = v.replace(/[^0-9]/g, "");
                    setMinutes(clean && Number(clean) > 59 ? "59" : clean);
                  }}
                />
                <Text style={styles.durationUnit}>minutes</Text>
              </View>
            </View>
            <View style={styles.chips}>
              {QUICK_DURATIONS.map((mins) => (
                <Chip
                  key={mins}
                  label={formatDuration(mins * 60)}
                  active={manualSeconds === mins * 60}
                  onPress={() => {
                    setHours(String(Math.floor(mins / 60)));
                    setMinutes(String(mins % 60));
                  }}
                />
              ))}
            </View>

            <Text style={styles.label}>Note (optional)</Text>
            <TextInput
              style={[styles.input, styles.noteInput]}
              placeholder="What did you cover?"
              placeholderTextColor="#8FA3BA"
              multiline
              maxLength={300}
              value={note}
              onChangeText={setNote}
            />

            <PrimaryButton
              label={manualSeconds >= MIN_SECONDS ? `Save ${formatDuration(manualSeconds)}` : "Save study time"}
              onPress={() => void saveManual()}
              loading={savingManual}
            />
          </View>
        )}

        {/* recent sessions */}
        <Text style={styles.sectionTitle}>Recent sessions</Text>
        {sessions.length === 0 ? (
          <Text style={styles.empty}>Your saved study sessions will show up here.</Text>
        ) : (
          sessions.map((s) => (
            <View key={s._id} style={styles.sessionRow}>
              <View style={[styles.sessionIcon, s.mode === "app" ? styles.sessionIconApp : styles.sessionIconManual]}>
                <Ionicons
                  name={s.mode === "app" ? "stopwatch" : "create"}
                  size={16}
                  color={s.mode === "app" ? Colors.primaryDark : "#B45309"}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.sessionTitle} numberOfLines={1}>
                  {s.subject || (s.mode === "app" ? "Studied with Super100" : "Studied without Super100")}
                </Text>
                <Text style={styles.sessionMeta} numberOfLines={1}>
                  {new Date(`${s.date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                  {" · "}
                  {s.mode === "app" ? "Timer" : "Added manually"}
                  {s.note ? ` · ${s.note}` : ""}
                </Text>
              </View>
              <Text style={styles.sessionDuration}>{formatDuration(s.durationSeconds)}</Text>
            </View>
          ))
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function ModeButton({
  active,
  icon,
  title,
  detail,
  onPress,
}: {
  active: boolean;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  detail: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.modeButton, active && styles.modeButtonActive]}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
    >
      <View style={[styles.modeIcon, active && styles.modeIconActive]}>
        <Ionicons name={icon} size={20} color={active ? "#FFFFFF" : Colors.primaryDark} />
      </View>
      <Text style={[styles.modeTitle, active && styles.modeTitleActive]}>{title}</Text>
      <Text style={styles.modeDetail}>{detail}</Text>
    </Pressable>
  );
}

function SecondaryButton({
  icon,
  label,
  onPress,
  tone = "default",
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  tone?: "default" | "danger";
}) {
  const color = tone === "danger" ? Colors.danger : Colors.primaryDark;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.secondaryButton, pressed && { opacity: 0.8 }]}
    >
      <Ionicons name={icon} size={18} color={color} />
      <Text style={[styles.secondaryLabel, { color }]}>{label}</Text>
    </Pressable>
  );
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.chip, active && styles.chipActive]}>
      <Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: Colors.softBackground },
  content: { padding: 16, gap: 14 },
  modeRow: { flexDirection: "row", gap: 10 },
  modeButton: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: 14,
    gap: 6,
  },
  modeButtonActive: { borderColor: Colors.primary, backgroundColor: "#EEF8FE" },
  modeIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: "#EEF8FE",
    alignItems: "center",
    justifyContent: "center",
  },
  modeIconActive: { backgroundColor: Colors.primary },
  modeTitle: { fontFamily: "Raleway_700Bold", fontSize: 14, color: Colors.textPrimary },
  modeTitleActive: { color: Colors.primaryDark },
  modeDetail: { fontFamily: "Nunito_400Regular", fontSize: 12, color: Colors.textMuted },
  card: {
    backgroundColor: Colors.background,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 16,
    gap: 12,
  },
  label: { fontFamily: "Nunito_700Bold", fontSize: 13.5, color: Colors.textPrimary },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: "Nunito_600SemiBold",
    fontSize: 15,
    color: Colors.textPrimary,
    backgroundColor: Colors.softBackground,
  },
  clockWrap: { alignItems: "center", paddingVertical: 14, gap: 8 },
  clock: {
    fontFamily: "Raleway_700Bold",
    fontSize: 48,
    color: Colors.primaryDeep,
    fontVariant: ["tabular-nums"],
    letterSpacing: 1,
  },
  clockStatus: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 8 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  clockStatusText: { fontFamily: "Nunito_400Regular", fontSize: 12.5, color: Colors.textMuted, textAlign: "center" },
  timerButtons: { flexDirection: "row", gap: 10 },
  secondaryButton: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  secondaryLabel: { fontFamily: "Nunito_700Bold", fontSize: 14.5 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.chipBackground,
  },
  chipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  chipText: { fontFamily: "Nunito_600SemiBold", fontSize: 13, color: Colors.textPrimary },
  chipTextActive: { color: "#FFFFFF" },
  durationRow: { flexDirection: "row", gap: 10 },
  durationField: { flex: 1, gap: 4 },
  durationInput: { textAlign: "center", fontSize: 22, fontFamily: "Raleway_700Bold" },
  durationUnit: { fontFamily: "Nunito_400Regular", fontSize: 12, color: Colors.textMuted, textAlign: "center" },
  noteInput: { minHeight: 70, textAlignVertical: "top" },
  sectionTitle: { fontFamily: "Raleway_700Bold", fontSize: 16, color: Colors.textPrimary, marginTop: 6 },
  empty: { fontFamily: "Nunito_400Regular", fontSize: 13.5, color: Colors.textMuted },
  sessionRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
  },
  sessionIcon: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  sessionIconApp: { backgroundColor: "#EEF8FE" },
  sessionIconManual: { backgroundColor: Colors.warningSoft },
  sessionTitle: { fontFamily: "Nunito_700Bold", fontSize: 14, color: Colors.textPrimary },
  sessionMeta: { fontFamily: "Nunito_400Regular", fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  sessionDuration: { fontFamily: "Raleway_700Bold", fontSize: 14, color: Colors.primaryDeep },
});
