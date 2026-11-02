import { Colors } from "@constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import React, { Component, ReactNode, useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ScrollViewInstance,
} from "react-native";

import { MockTest, addMockTest, deleteMockTest, fetchMockTests } from "@utils/api";

// single series → one hue, no legend (the card title names it)
const BAR_COLOR = Colors.primary;
const CHART_HEIGHT = 120;
// past this many tests the bars get a fixed width and the chart scrolls
const SCROLL_AFTER = 14;
const DEFAULT_FULL_MARKS = 200; // CEE full marks

const RANGES = [
  { key: "1m", label: "1 Month", months: 1 },
  { key: "3m", label: "3 Months", months: 3 },
  { key: "6m", label: "6 Months", months: 6 },
  { key: "1y", label: "1 Year", months: 12 },
] as const;
type RangeKey = (typeof RANGES)[number]["key"];

// the date picker is a native module; an app build without it must not take
// the whole Progress screen down, so it's loaded lazily and optional
type DatePickerModule = typeof import("@react-native-community/datetimepicker");
let datePicker: DatePickerModule | null | undefined;
function getDatePicker(): DatePickerModule | null {
  if (datePicker === undefined) {
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      datePicker = require("@react-native-community/datetimepicker") as DatePickerModule;
    } catch {
      datePicker = null;
    }
  }
  return datePicker;
}

const pad = (n: number) => String(n).padStart(2, "0");
const dateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromKey = (key: string) => new Date(`${key}T00:00:00`);
const pctOf = (t: MockTest) => Math.round((t.marks / t.totalMarks) * 1000) / 10;
const shortDate = (key: string) =>
  fromKey(key).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const longDate = (key: string) =>
  fromKey(key).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });

const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;
// drop anything the chart can't draw (bad date, zero full marks)
const validTests = (list: MockTest[]) =>
  (Array.isArray(list) ? list : []).filter(
    (t) =>
      t &&
      typeof t.date === "string" &&
      DATE_KEY.test(t.date) &&
      Number(t.totalMarks) > 0 &&
      Number.isFinite(Number(t.marks)),
  );

function rangeStart(months: number): string {
  const d = new Date();
  d.setMonth(d.getMonth() - months);
  return dateKey(d);
}

// "Mock tests" card on the Progress screen: students log the date + marks of
// mock tests they took elsewhere and see their score trend over a range
// any failure inside the card shows a small message instead of crashing the
// whole Progress screen
class MockTestsBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    console.warn("Mock tests card crashed:", error);
  }

  render() {
    if (this.state.failed) {
      return (
        <View style={styles.card}>
          <Text style={styles.title}>Mock tests</Text>
          <Text style={styles.sub}>Couldn&apos;t show your mock tests right now.</Text>
          <Pressable style={styles.addBtn} onPress={() => this.setState({ failed: false })}>
            <Text style={styles.addText}>Try again</Text>
          </Pressable>
        </View>
      );
    }
    return this.props.children;
  }
}

export default function MockTestsCard() {
  return (
    <MockTestsBoundary>
      <MockTestsCardInner />
    </MockTestsBoundary>
  );
}

function MockTestsCardInner() {
  const [tests, setTests] = useState<MockTest[]>([]);
  const [loading, setLoading] = useState(true);
  const [range, setRange] = useState<RangeKey>("3m");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const scrollRef = useRef<ScrollViewInstance>(null);

  const load = useCallback(async () => {
    try {
      setTests(validTests(await fetchMockTests()));
    } catch {
      // keep whatever we had; the card shows its empty state otherwise
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchMockTests()
      .then((list) => active && setTests(validTests(list)))
      .catch(() => undefined)
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const months = RANGES.find((r) => r.key === range)?.months ?? 3;
  const since = rangeStart(months);
  const inRange = tests.filter((t) => t.date >= since);
  const scores = inRange.map(pctOf);
  const average = scores.length ? Math.round((scores.reduce((a, b) => a + b, 0) / scores.length) * 10) / 10 : 0;
  const best = scores.length ? Math.max(...scores) : 0;
  const change = scores.length >= 2 ? Math.round((scores[scores.length - 1] - scores[0]) * 10) / 10 : null;
  const selected = inRange.find((t) => t._id === selectedId) ?? null;
  const scrolls = inRange.length > SCROLL_AFTER;

  const confirmDelete = (test: MockTest) => {
    Alert.alert(
      "Delete this mock test?",
      `${test.title || "Mock test"} · ${longDate(test.date)} · ${test.marks}/${test.totalMarks}`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            try {
              await deleteMockTest(test._id);
              if (selectedId === test._id) setSelectedId(null);
              setTests((prev) => prev.filter((t) => t._id !== test._id));
            } catch (err) {
              Alert.alert("Could not delete", err instanceof Error ? err.message : "Please try again.");
            }
          },
        },
      ],
    );
  };

  const bars = inRange.map((t) => {
    const pct = pctOf(t);
    const isSelected = t._id === selectedId;
    return (
      <Pressable
        key={t._id}
        style={[styles.col, scrolls && styles.colFixed]}
        onPress={() => setSelectedId(isSelected ? null : t._id)}
        hitSlop={{ top: 8, bottom: 8 }}
        accessibilityLabel={`${t.title || "Mock test"}, ${longDate(t.date)}: ${t.marks} of ${t.totalMarks}, ${pct}%`}
      >
        <View
          style={[
            styles.bar,
            { height: Math.max(4, (pct / 100) * CHART_HEIGHT) },
            selectedId !== null && !isSelected && styles.dimmed,
          ]}
        />
      </Pressable>
    );
  });

  return (
    <View style={styles.card}>
      <View style={styles.head}>
        <View style={styles.flex}>
          <Text style={styles.title}>Mock tests</Text>
          <Text style={styles.sub}>Add your mock test marks to track your score</Text>
        </View>
        <Pressable style={styles.addBtn} onPress={() => setAddOpen(true)} hitSlop={6}>
          <Ionicons name="add" size={16} color="#FFFFFF" />
          <Text style={styles.addText}>Add</Text>
        </Pressable>
      </View>

      {/* range filter */}
      <View style={styles.ranges}>
        {RANGES.map((r) => (
          <Pressable
            key={r.key}
            onPress={() => {
              setRange(r.key);
              setSelectedId(null);
            }}
            style={[styles.range, range === r.key && styles.rangeActive]}
          >
            <Text style={[styles.rangeText, range === r.key && styles.rangeTextActive]}>{r.label}</Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.primary} style={{ paddingVertical: 24 }} />
      ) : inRange.length === 0 ? (
        <Pressable style={styles.empty} onPress={() => setAddOpen(true)}>
          <Ionicons name="document-text-outline" size={26} color={Colors.primary} />
          <Text style={styles.emptyTitle}>
            {tests.length ? "No mock tests in this period" : "No mock tests yet"}
          </Text>
          <Text style={styles.emptyText}>Tap here to add the date and marks of a test you took.</Text>
        </Pressable>
      ) : (
        <>
          <View style={styles.tiles}>
            <Tile value={String(inRange.length)} label="Tests" />
            <Tile value={`${average}%`} label="Average" />
            <Tile value={`${best}%`} label="Best" />
            <Tile
              value={change === null ? "—" : `${change > 0 ? "+" : ""}${change}%`}
              label="Change"
              icon={change === null || change === 0 ? undefined : change > 0 ? "trending-up" : "trending-down"}
              iconColor={change !== null && change < 0 ? Colors.danger : Colors.success}
            />
          </View>

          {/* score trend: one bar per test, oldest → newest */}
          <View style={styles.chartRow}>
            <View style={styles.yAxis}>
              {["100%", "50%", "0%"].map((label) => (
                <Text key={label} style={styles.axisText}>{label}</Text>
              ))}
            </View>
            <View style={styles.flex}>
              <View style={styles.plot}>
                <View style={[styles.grid, { top: 0 }]} />
                <View style={[styles.grid, { top: CHART_HEIGHT / 2 }]} />
                <View style={[styles.avgLine, { bottom: (average / 100) * CHART_HEIGHT }]} />
                {scrolls ? (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.barsScroll}
                    ref={scrollRef}
                    // start at the newest tests
                    onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: false })}
                  >
                    {bars}
                  </ScrollView>
                ) : (
                  <View style={styles.bars}>{bars}</View>
                )}
                <View style={styles.baseline} />
              </View>
              <View style={styles.xAxis}>
                <Text style={styles.axisText}>{shortDate(inRange[0].date)}</Text>
                {inRange.length > 1 ? (
                  <Text style={styles.axisText}>{shortDate(inRange[inRange.length - 1].date)}</Text>
                ) : null}
              </View>
            </View>
          </View>

          {selected ? (
            <View style={styles.tooltip}>
              <View style={styles.flex}>
                <Text style={styles.tooltipTitle} numberOfLines={1}>{selected.title || "Mock test"}</Text>
                <Text style={styles.tooltipSub}>{longDate(selected.date)}</Text>
              </View>
              <Text style={styles.tooltipValue}>
                {selected.marks}/{selected.totalMarks}
              </Text>
              <Text style={styles.tooltipPct}>{pctOf(selected)}%</Text>
            </View>
          ) : (
            <Text style={styles.hint}>Dashed line = your average ({average}%) · tap a bar for details</Text>
          )}

          {/* the same data as a list (newest first) — also where tests are deleted */}
          <View style={styles.list}>
            {[...inRange].reverse().map((t) => {
              const pct = pctOf(t);
              return (
                <View key={t._id} style={styles.row}>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle} numberOfLines={1}>{t.title || "Mock test"}</Text>
                    <Text style={styles.rowSub}>{longDate(t.date)}</Text>
                  </View>
                  <View style={styles.rowScore}>
                    <Text style={styles.rowMarks}>{t.marks}/{t.totalMarks}</Text>
                    <Text style={styles.rowPct}>{pct}%</Text>
                  </View>
                  <Pressable hitSlop={8} onPress={() => confirmDelete(t)} accessibilityLabel="Delete mock test">
                    <Ionicons name="trash-outline" size={17} color={Colors.textMuted} />
                  </Pressable>
                </View>
              );
            })}
          </View>
        </>
      )}

      <AddMockTestModal
        visible={addOpen}
        onClose={() => setAddOpen(false)}
        onSaved={(test) => {
          setAddOpen(false);
          setTests((prev) =>
            validTests([...prev, test]).sort((a, b) => a.date.localeCompare(b.date)),
          );
          // make sure the new test is visible in the chosen range
          if (test.date < since) setRange("1y");
          void load();
        }}
      />
    </View>
  );
}

function Tile({
  value,
  label,
  icon,
  iconColor,
}: {
  value: string;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
}) {
  return (
    <View style={styles.tile}>
      <View style={styles.tileTop}>
        {icon ? <Ionicons name={icon} size={13} color={iconColor} /> : null}
        <Text style={styles.tileValue}>{value}</Text>
      </View>
      <Text style={styles.tileLabel}>{label}</Text>
    </View>
  );
}

function AddMockTestModal({
  visible,
  onClose,
  onSaved,
}: {
  visible: boolean;
  onClose: () => void;
  onSaved: (test: MockTest) => void;
}) {
  const [title, setTitle] = useState("");
  const [date, setDate] = useState(() => new Date());
  const [marks, setMarks] = useState("");
  const [fullMarks, setFullMarks] = useState(String(DEFAULT_FULL_MARKS));
  const [saving, setSaving] = useState(false);

  const picker = getDatePicker();
  const pickAndroidDate = () => {
    if (!picker) return;
    picker.DateTimePickerAndroid.open({
      value: date,
      mode: "date",
      maximumDate: new Date(),
      onValueChange: (_event, picked) => setDate(picked),
    });
  };

  const save = async () => {
    const m = Number(marks);
    const total = Number(fullMarks);
    if (!Number.isFinite(total) || total <= 0) {
      Alert.alert("Full marks needed", "Enter the test's full marks, e.g. 200.");
      return;
    }
    if (marks.trim() === "" || !Number.isFinite(m) || m < 0 || m > total) {
      Alert.alert("Check your marks", `Marks must be between 0 and ${total}.`);
      return;
    }
    setSaving(true);
    try {
      const test = await addMockTest({
        title: title.trim() || undefined,
        date: dateKey(date),
        marks: m,
        totalMarks: total,
      });
      setTitle("");
      setMarks("");
      setDate(new Date());
      onSaved(test);
    } catch (err) {
      Alert.alert("Could not save", err instanceof Error ? err.message : "Please try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable style={styles.modalCard} onPress={() => undefined}>
            <Text style={styles.modalTitle}>Add mock test</Text>

            <Text style={styles.label}>Test name (optional)</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              placeholder="e.g. CEE Model Test 3"
              placeholderTextColor="#9AABC2"
              maxLength={80}
            />

            <Text style={styles.label}>Test date</Text>
            {!picker ? (
              // no native picker in this build: quick day choices instead
              <View style={styles.dayChoices}>
                {[0, 1, 2, 7].map((daysAgo) => {
                  const d = new Date();
                  d.setDate(d.getDate() - daysAgo);
                  const active = dateKey(d) === dateKey(date);
                  return (
                    <Pressable
                      key={daysAgo}
                      style={[styles.dayChoice, active && styles.dayChoiceActive]}
                      onPress={() => setDate(d)}
                    >
                      <Text style={[styles.dayChoiceText, active && styles.dayChoiceTextActive]}>
                        {daysAgo === 0 ? "Today" : daysAgo === 1 ? "Yesterday" : `${daysAgo} days ago`}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : Platform.OS === "android" ? (
              <Pressable style={[styles.input, styles.dateInput]} onPress={pickAndroidDate}>
                <Ionicons name="calendar-outline" size={16} color={Colors.primaryDark} />
                <Text style={styles.dateText}>{longDate(dateKey(date))}</Text>
              </Pressable>
            ) : (
              <picker.default
                value={date}
                mode="date"
                maximumDate={new Date()}
                onValueChange={(_event, picked) => setDate(picked)}
                style={{ alignSelf: "flex-start" }}
              />
            )}

            <View style={styles.marksRow}>
              <View style={styles.flex}>
                <Text style={styles.label}>Marks obtained</Text>
                <TextInput
                  style={styles.input}
                  value={marks}
                  onChangeText={setMarks}
                  placeholder="e.g. 152"
                  placeholderTextColor="#9AABC2"
                  keyboardType="decimal-pad"
                />
              </View>
              <Text style={styles.slash}>/</Text>
              <View style={styles.flex}>
                <Text style={styles.label}>Full marks</Text>
                <TextInput
                  style={styles.input}
                  value={fullMarks}
                  onChangeText={setFullMarks}
                  placeholder="200"
                  placeholderTextColor="#9AABC2"
                  keyboardType="decimal-pad"
                />
              </View>
            </View>

            <View style={styles.modalActions}>
              <Pressable style={[styles.modalBtn, styles.modalBtnGhost]} onPress={onClose}>
                <Text style={styles.modalBtnGhostText}>Cancel</Text>
              </Pressable>
              <Pressable
                style={[styles.modalBtn, saving && styles.dimmed]}
                onPress={() => void save()}
                disabled={saving}
              >
                {saving ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.modalBtnText}>Save</Text>
                )}
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  dimmed: { opacity: 0.35 },
  card: { backgroundColor: Colors.background, borderRadius: 18, padding: 16, gap: 12 },
  head: { flexDirection: "row", alignItems: "center", gap: 10 },
  title: { fontFamily: "Raleway_700Bold", fontSize: 16, color: Colors.textPrimary },
  sub: { fontFamily: "Nunito_400Regular", fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  addText: { fontFamily: "Nunito_700Bold", fontSize: 12.5, color: "#FFFFFF" },

  ranges: { flexDirection: "row", padding: 3, borderRadius: 12, backgroundColor: Colors.softBackground },
  range: { flex: 1, alignItems: "center", paddingVertical: 7, borderRadius: 9 },
  rangeActive: {
    backgroundColor: Colors.background,
    shadowColor: Colors.primaryDeep,
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  rangeText: { fontFamily: "Nunito_700Bold", fontSize: 12, color: Colors.textMuted },
  rangeTextActive: { color: Colors.primaryDark },

  empty: {
    alignItems: "center",
    gap: 4,
    paddingVertical: 22,
    paddingHorizontal: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: Colors.border,
  },
  emptyTitle: { fontFamily: "Raleway_700Bold", fontSize: 14.5, color: Colors.textPrimary },
  emptyText: { fontFamily: "Nunito_400Regular", fontSize: 12.5, color: Colors.textMuted, textAlign: "center" },

  tiles: { flexDirection: "row", gap: 8 },
  tile: { flex: 1, backgroundColor: Colors.softBackground, borderRadius: 12, paddingVertical: 10, alignItems: "center", gap: 2 },
  tileTop: { flexDirection: "row", alignItems: "center", gap: 3 },
  tileValue: { fontFamily: "Raleway_700Bold", fontSize: 15, color: Colors.textPrimary },
  tileLabel: { fontFamily: "Nunito_600SemiBold", fontSize: 11, color: Colors.textMuted },

  chartRow: { flexDirection: "row", gap: 6 },
  yAxis: { height: CHART_HEIGHT, justifyContent: "space-between", alignItems: "flex-end", marginTop: -6, paddingBottom: 0 },
  axisText: { fontFamily: "Nunito_600SemiBold", fontSize: 10, color: Colors.textMuted },
  plot: { height: CHART_HEIGHT, justifyContent: "flex-end" },
  grid: { position: "absolute", left: 0, right: 0, height: 1, backgroundColor: "#EEF2F7" },
  baseline: { height: 1, backgroundColor: Colors.border },
  avgLine: {
    position: "absolute",
    left: 0,
    right: 0,
    borderTopWidth: 1.5,
    borderStyle: "dashed",
    borderColor: Colors.textMuted,
    zIndex: 1,
  },
  bars: { flex: 1, flexDirection: "row", alignItems: "flex-end", gap: 4 },
  barsScroll: { alignItems: "flex-end", gap: 4, height: CHART_HEIGHT },
  col: { flex: 1, maxWidth: 28, height: CHART_HEIGHT, justifyContent: "flex-end" },
  colFixed: { flex: 0, width: 16 },
  bar: { backgroundColor: BAR_COLOR, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  xAxis: { flexDirection: "row", justifyContent: "space-between", marginTop: 4 },

  tooltip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.softBackground,
    borderRadius: 12,
    padding: 10,
  },
  tooltipTitle: { fontFamily: "Nunito_700Bold", fontSize: 13, color: Colors.textPrimary },
  tooltipSub: { fontFamily: "Nunito_400Regular", fontSize: 11.5, color: Colors.textMuted },
  tooltipValue: { fontFamily: "Nunito_700Bold", fontSize: 13, color: Colors.textPrimary },
  tooltipPct: { fontFamily: "Raleway_700Bold", fontSize: 15, color: Colors.primaryDark },
  hint: { fontFamily: "Nunito_400Regular", fontSize: 11.5, color: Colors.textMuted },

  list: { borderTopWidth: 1, borderTopColor: Colors.border },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#EEF2F7",
  },
  rowTitle: { fontFamily: "Nunito_700Bold", fontSize: 13.5, color: Colors.textPrimary },
  rowSub: { fontFamily: "Nunito_400Regular", fontSize: 11.5, color: Colors.textMuted },
  rowScore: { alignItems: "flex-end" },
  rowMarks: { fontFamily: "Nunito_700Bold", fontSize: 13.5, color: Colors.textPrimary },
  rowPct: { fontFamily: "Nunito_600SemiBold", fontSize: 11.5, color: Colors.textMuted },

  backdrop: {
    flex: 1,
    backgroundColor: "rgba(11,31,58,0.5)",
    justifyContent: "center",
    padding: 24,
  },
  modalCard: { backgroundColor: Colors.background, borderRadius: 18, padding: 18, gap: 6 },
  modalTitle: { fontFamily: "Raleway_700Bold", fontSize: 17, color: Colors.textPrimary, marginBottom: 4 },
  label: { fontFamily: "Nunito_700Bold", fontSize: 12.5, color: Colors.textPrimary, marginTop: 6 },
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
  dateInput: { flexDirection: "row", alignItems: "center", gap: 8 },
  dateText: { fontFamily: "Nunito_600SemiBold", fontSize: 14, color: Colors.textPrimary },
  dayChoices: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  dayChoice: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: Colors.chipBackground,
  },
  dayChoiceActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  dayChoiceText: { fontFamily: "Nunito_600SemiBold", fontSize: 12.5, color: Colors.textPrimary },
  dayChoiceTextActive: { color: "#FFFFFF" },
  marksRow: { flexDirection: "row", alignItems: "flex-end", gap: 8 },
  slash: { fontFamily: "Raleway_700Bold", fontSize: 20, color: Colors.textMuted, paddingBottom: 9 },
  modalActions: { flexDirection: "row", gap: 10, marginTop: 14 },
  modalBtn: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: Colors.primary,
  },
  modalBtnText: { fontFamily: "Nunito_700Bold", fontSize: 14, color: "#FFFFFF" },
  modalBtnGhost: { backgroundColor: Colors.chipBackground, borderWidth: 1, borderColor: Colors.border },
  modalBtnGhostText: { fontFamily: "Nunito_700Bold", fontSize: 14, color: Colors.primaryDark },
});
