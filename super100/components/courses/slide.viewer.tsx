import { Ionicons } from "@expo/vector-icons";
import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  FlatList,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type ListViewToken,
  type ScrollViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import type { CourseMaterial } from "@utils/api";

interface SlideViewerProps {
  slides: CourseMaterial[];
  startIndex: number | null; // null = closed
  onClose: () => void;
  onSlideSeen?: (slide: CourseMaterial) => void;
}

// full-screen, swipeable slide deck with a page counter and thumbnail strip.
// the parent remounts it (via `key`) per opening so `startIndex` seeds state.
export default function SlideViewer({
  slides,
  startIndex,
  onClose,
  onSlideSeen,
}: SlideViewerProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlatList<CourseMaterial>>(null);
  const thumbsRef = useRef<ScrollViewInstance>(null);
  const [index, setIndex] = useState(startIndex ?? 0);

  useEffect(() => {
    const slide = slides[index];
    if (startIndex !== null && slide) onSlideSeen?.(slide);
    thumbsRef.current?.scrollTo({ x: Math.max(0, index * 62 - width / 2 + 31), animated: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [index, startIndex]);

  const onViewableItemsChanged = useCallback(
    ({ viewableItems }: { viewableItems: ListViewToken[] }) => {
      const first = viewableItems[0];
      if (first?.index != null) setIndex(first.index);
    },
    [],
  );

  const goTo = (next: number) => {
    if (next < 0 || next >= slides.length) return;
    listRef.current?.scrollToIndex({ index: next, animated: true });
    setIndex(next);
  };

  const current = slides[index];
  const imageHeight = height - insets.top - insets.bottom - 190;

  return (
    <Modal
      visible={startIndex !== null}
      animationType="fade"
      onRequestClose={onClose}
      statusBarTranslucent
    >
      <View style={styles.screen}>
        <View style={[styles.topBar, { paddingTop: insets.top + 8 }]}>
          <Pressable style={styles.iconBtn} onPress={onClose} hitSlop={8}>
            <Ionicons name="close" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={styles.topTitles}>
            <Text style={styles.title} numberOfLines={1}>
              {current?.title || `Slide ${index + 1}`}
            </Text>
            <Text style={styles.counter}>
              {index + 1} / {slides.length}
            </Text>
          </View>
          <View style={styles.iconBtnPlaceholder} />
        </View>

        {startIndex !== null ? (
          <FlatList
            ref={listRef}
            data={slides}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            initialScrollIndex={startIndex}
            getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
            keyExtractor={(item, i) => `${item.url}-${i}`}
            onViewableItemsChanged={onViewableItemsChanged}
            viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
            renderItem={({ item }) => (
              <ScrollView
                style={{ width }}
                contentContainerStyle={styles.page}
                maximumZoomScale={4}
                minimumZoomScale={1}
                centerContent
                showsHorizontalScrollIndicator={false}
                showsVerticalScrollIndicator={false}
              >
                <Image
                  source={{ uri: item.url }}
                  style={{ width, height: imageHeight }}
                  resizeMode="contain"
                />
              </ScrollView>
            )}
          />
        ) : null}

        <View style={[styles.bottom, { paddingBottom: insets.bottom + 12 }]}>
          <View style={styles.navRow}>
            <Pressable
              style={[styles.navBtn, index === 0 && styles.navBtnDisabled]}
              onPress={() => goTo(index - 1)}
              disabled={index === 0}
            >
              <Ionicons name="chevron-back" size={18} color="#FFFFFF" />
              <Text style={styles.navText}>Prev</Text>
            </Pressable>
            <Pressable
              style={[
                styles.navBtn,
                index >= slides.length - 1 && styles.navBtnDisabled,
              ]}
              onPress={() => goTo(index + 1)}
              disabled={index >= slides.length - 1}
            >
              <Text style={styles.navText}>Next</Text>
              <Ionicons name="chevron-forward" size={18} color="#FFFFFF" />
            </Pressable>
          </View>
          <ScrollView
            ref={thumbsRef}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbs}
          >
            {slides.map((slide, i) => (
              <Pressable
                key={`${slide.url}-${i}`}
                onPress={() => goTo(i)}
                style={[styles.thumbWrap, i === index && styles.thumbActive]}
              >
                <Image source={{ uri: slide.url }} style={styles.thumb} />
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: "#05080F",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 14,
    paddingBottom: 10,
    gap: 10,
  },
  iconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: "rgba(255,255,255,0.14)",
    alignItems: "center",
    justifyContent: "center",
  },
  iconBtnPlaceholder: {
    width: 38,
  },
  topTitles: {
    flex: 1,
    alignItems: "center",
  },
  title: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14.5,
    color: "#FFFFFF",
  },
  counter: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12,
    color: "rgba(255,255,255,0.6)",
    marginTop: 2,
  },
  page: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  bottom: {
    gap: 12,
    paddingTop: 8,
  },
  navRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  navBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(255,255,255,0.14)",
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  navBtnDisabled: {
    opacity: 0.35,
  },
  navText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: "#FFFFFF",
  },
  thumbs: {
    gap: 8,
    paddingHorizontal: 16,
  },
  thumbWrap: {
    borderRadius: 8,
    borderWidth: 2,
    borderColor: "transparent",
    opacity: 0.55,
  },
  thumbActive: {
    borderColor: "#208AEF",
    opacity: 1,
  },
  thumb: {
    width: 50,
    height: 36,
    borderRadius: 6,
    backgroundColor: "#1A2233",
  },
});
