import ScreenHeader from "@components/common/screen.header";
import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import SlideViewer from "@components/courses/slide.viewer";
import { Colors } from "@constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { CourseMaterial, fetchCourseContent } from "@utils/api";
import { materialBadge, materialKind, type MaterialKind } from "@utils/materials";
import { getViewedMaterials, markMaterialViewed } from "@utils/storage";

type Tab = "notes" | "slides";

const KIND_STYLE: Record<MaterialKind, { icon: keyof typeof Ionicons.glyphMap; color: string; bg: string }> = {
  pdf: { icon: "document-text", color: "#D93025", bg: "#FDECEC" },
  office: { icon: "document", color: "#0A6DA3", bg: "#EEF8FE" },
  image: { icon: "image", color: "#7C3AED", bg: "#F1EAFE" },
  video: { icon: "videocam", color: "#B45309", bg: "#FFF4E0" },
  link: { icon: "link", color: Colors.primaryDark, bg: Colors.chipBackground },
};

export default function CourseMaterialsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const params = useLocalSearchParams<{ id: string; name?: string; tab?: string }>();
  const courseId = Array.isArray(params.id) ? params.id[0] : params.id;
  const courseName = Array.isArray(params.name) ? params.name[0] : params.name;

  const [tab, setTab] = useState<Tab>(params.tab === "slides" ? "slides" : "notes");
  const [notes, setNotes] = useState<CourseMaterial[]>([]);
  const [slides, setSlides] = useState<CourseMaterial[]>([]);
  const [viewed, setViewed] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [slideIndex, setSlideIndex] = useState<number | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [content, seen] = await Promise.all([
        fetchCourseContent(courseId!),
        getViewedMaterials(courseId!),
      ]);
      setNotes(content.notes);
      setSlides(content.slides);
      setViewed(seen);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load study materials.");
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  const markViewed = useCallback(
    (item: CourseMaterial) => {
      void markMaterialViewed(courseId!, item.url).then(setViewed);
    },
    [courseId],
  );

  // image slides open in the swipeable deck; anything else is a document
  const imageSlides = useMemo(
    () => slides.filter((s) => materialKind(s.url) === "image"),
    [slides],
  );

  const filter = (items: CourseMaterial[]) => {
    const q = query.trim().toLowerCase();
    return q ? items.filter((i) => (i.title || "").toLowerCase().includes(q)) : items;
  };
  const visibleNotes = filter(notes);
  const visibleSlides = filter(slides);

  const allMaterials = [...notes, ...slides];
  const viewedCount = allMaterials.filter((m) => viewed.includes(m.url)).length;
  const viewedPct = allMaterials.length
    ? Math.round((viewedCount / allMaterials.length) * 100)
    : 0;

  const openDocument = (item: CourseMaterial, fallbackTitle: string) => {
    markViewed(item);
    router.push({
      pathname: "/(routes)/doc-viewer",
      params: { url: item.url, title: item.title || fallbackTitle },
    });
  };

  const openItem = (item: CourseMaterial, fallbackTitle: string) => {
    const deckIndex = tab === "slides" ? imageSlides.indexOf(item) : -1;
    if (deckIndex >= 0) setSlideIndex(deckIndex);
    else openDocument(item, fallbackTitle);
  };

  if (loading) return <LoadingView label="Loading study materials..." />;
  if (error) return <ErrorState message={error} onRetry={() => void load()} />;

  const cardWidth = (width - 16 * 2 - 12) / 2;

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Study Materials"
        subtitle={courseName || "Notes & slides"}
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 30 }]}
        keyboardShouldPersistTaps="handled"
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
      >
        {allMaterials.length > 0 ? (
          <View style={styles.progressCard}>
            <View style={styles.progressTop}>
              <View style={styles.progressIcon}>
                <Ionicons name="library" size={18} color={Colors.primaryDark} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.progressTitle}>
                  {viewedCount} of {allMaterials.length} materials opened
                </Text>
                <Text style={styles.progressSub}>
                  {notes.length} notes · {slides.length} slides
                </Text>
              </View>
              <Text style={styles.progressPct}>{viewedPct}%</Text>
            </View>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${viewedPct}%` }]} />
            </View>
          </View>
        ) : null}

        <View style={styles.segment}>
          {(["notes", "slides"] as Tab[]).map((key) => {
            const active = tab === key;
            const count = key === "notes" ? notes.length : slides.length;
            return (
              <Pressable
                key={key}
                style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                onPress={() => setTab(key)}
              >
                <Ionicons
                  name={key === "notes" ? "document-text" : "easel"}
                  size={15}
                  color={active ? "#FFFFFF" : Colors.textMuted}
                />
                <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                  {key === "notes" ? "Notes" : "Slides"}
                </Text>
                <View style={[styles.countPill, active && styles.countPillActive]}>
                  <Text style={[styles.countText, active && styles.countTextActive]}>
                    {count}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {(tab === "notes" ? notes : slides).length > 3 ? (
          <View style={styles.search}>
            <Ionicons name="search" size={17} color={Colors.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={`Search ${tab}…`}
              placeholderTextColor="#9AA9BC"
              style={styles.searchInput}
            />
            {query ? (
              <Pressable onPress={() => setQuery("")} hitSlop={8}>
                <Ionicons name="close-circle" size={17} color={Colors.textMuted} />
              </Pressable>
            ) : null}
          </View>
        ) : null}

        {tab === "notes" ? (
          visibleNotes.length === 0 ? (
            <EmptyState
              emoji="📒"
              title={query ? "No matching notes" : "No notes yet"}
              message={query ? "Try a different search." : "Your teacher hasn't uploaded notes for this course yet."}
            />
          ) : (
            <View style={styles.list}>
              {visibleNotes.map((note, index) => {
                const kind = materialKind(note.url);
                const k = KIND_STYLE[kind];
                const seen = viewed.includes(note.url);
                const fallback = `Note ${index + 1}`;
                return (
                  <Pressable
                    key={`${note.url}-${index}`}
                    style={({ pressed }) => [styles.noteRow, pressed && styles.pressed]}
                    onPress={() => openItem(note, fallback)}
                  >
                    <View style={[styles.noteIcon, { backgroundColor: k.bg }]}>
                      <Ionicons name={k.icon} size={20} color={k.color} />
                    </View>
                    <View style={styles.flex}>
                      <Text style={styles.noteTitle} numberOfLines={2}>
                        {note.title || fallback}
                      </Text>
                      <View style={styles.metaRow}>
                        <Text style={[styles.badge, { color: k.color, backgroundColor: k.bg }]}>
                          {materialBadge(kind)}
                        </Text>
                        {seen ? (
                          <View style={styles.seenRow}>
                            <Ionicons name="checkmark-circle" size={13} color={Colors.success} />
                            <Text style={styles.seenText}>Opened</Text>
                          </View>
                        ) : (
                          <Text style={styles.newText}>New</Text>
                        )}
                      </View>
                    </View>
                    <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
                  </Pressable>
                );
              })}
            </View>
          )
        ) : visibleSlides.length === 0 ? (
          <EmptyState
            emoji="🖼️"
            title={query ? "No matching slides" : "No slides yet"}
            message={query ? "Try a different search." : "Slides for this course will appear here."}
          />
        ) : (
          <>
            {imageSlides.length > 1 && !query ? (
              <Pressable style={styles.playDeck} onPress={() => setSlideIndex(0)}>
                <Ionicons name="play" size={16} color="#FFFFFF" />
                <Text style={styles.playDeckText}>
                  View all {imageSlides.length} slides
                </Text>
              </Pressable>
            ) : null}
            <View style={styles.grid}>
              {visibleSlides.map((slide, index) => {
                const kind = materialKind(slide.url);
                const seen = viewed.includes(slide.url);
                const fallback = `Slide ${index + 1}`;
                return (
                  <Pressable
                    key={`${slide.url}-${index}`}
                    style={({ pressed }) => [styles.slideCard, { width: cardWidth }, pressed && styles.pressed]}
                    onPress={() => openItem(slide, fallback)}
                  >
                    {kind === "image" ? (
                      <Image source={{ uri: slide.url }} style={styles.slideThumb} resizeMode="cover" />
                    ) : (
                      <View style={[styles.slideThumb, styles.slideThumbDoc, { backgroundColor: KIND_STYLE[kind].bg }]}>
                        <Ionicons name={KIND_STYLE[kind].icon} size={28} color={KIND_STYLE[kind].color} />
                        <Text style={[styles.docBadge, { color: KIND_STYLE[kind].color }]}>
                          {materialBadge(kind)}
                        </Text>
                      </View>
                    )}
                    {seen ? (
                      <View style={styles.seenDot}>
                        <Ionicons name="checkmark" size={11} color="#FFFFFF" />
                      </View>
                    ) : null}
                    <Text style={styles.slideTitle} numberOfLines={2}>
                      {slide.title || fallback}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </>
        )}
      </ScrollView>

      <SlideViewer
        key={slideIndex === null ? "closed" : "open"}
        slides={imageSlides}
        startIndex={slideIndex}
        onClose={() => setSlideIndex(null)}
        onSlideSeen={markViewed}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  flex: {
    flex: 1,
  },
  content: {
    padding: 16,
    gap: 14,
  },
  pressed: {
    opacity: 0.85,
  },
  progressCard: {
    backgroundColor: Colors.background,
    borderRadius: 18,
    padding: 14,
    gap: 12,
  },
  progressTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  progressIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  progressTitle: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.textPrimary,
  },
  progressSub: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 1,
  },
  progressPct: {
    fontFamily: "Raleway_700Bold",
    fontSize: 18,
    color: Colors.primaryDark,
  },
  track: {
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.chipBackground,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: 4,
    backgroundColor: Colors.primary,
  },
  segment: {
    flexDirection: "row",
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 5,
    gap: 5,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingVertical: 10,
    borderRadius: 12,
  },
  segmentBtnActive: {
    backgroundColor: Colors.primary,
  },
  segmentText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.textMuted,
  },
  segmentTextActive: {
    color: "#FFFFFF",
  },
  countPill: {
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 999,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
  },
  countPillActive: {
    backgroundColor: "rgba(255,255,255,0.25)",
  },
  countText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  countTextActive: {
    color: "#FFFFFF",
  },
  search: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: Colors.background,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 12,
  },
  searchInput: {
    flex: 1,
    fontFamily: "Nunito_400Regular",
    fontSize: 14.5,
    color: Colors.textPrimary,
    paddingVertical: 11,
  },
  list: {
    gap: 10,
  },
  noteRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 12,
  },
  noteIcon: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: "center",
    justifyContent: "center",
  },
  noteTitle: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    lineHeight: 19,
    color: Colors.textPrimary,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginTop: 5,
  },
  badge: {
    fontFamily: "Nunito_700Bold",
    fontSize: 10,
    letterSpacing: 0.6,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: "hidden",
  },
  seenRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
  },
  seenText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 11.5,
    color: Colors.success,
  },
  newText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 11.5,
    color: Colors.accent,
  },
  playDeck: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    backgroundColor: Colors.primaryDark,
    borderRadius: 14,
    paddingVertical: 12,
  },
  playDeckText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: "#FFFFFF",
  },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
  },
  slideCard: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 8,
    gap: 8,
  },
  slideThumb: {
    width: "100%",
    aspectRatio: 16 / 10,
    borderRadius: 11,
    backgroundColor: Colors.chipBackground,
  },
  slideThumbDoc: {
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
  },
  docBadge: {
    fontFamily: "Nunito_700Bold",
    fontSize: 10.5,
    letterSpacing: 0.8,
  },
  seenDot: {
    position: "absolute",
    top: 14,
    right: 14,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: Colors.success,
    alignItems: "center",
    justifyContent: "center",
  },
  slideTitle: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12.5,
    lineHeight: 16,
    color: Colors.textPrimary,
    paddingHorizontal: 2,
    paddingBottom: 2,
  },
});
