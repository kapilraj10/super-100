import OptionSelector from "@components/onboarding/OptionSelector";
import OnboardingSlide from "@components/onboarding/OnboardingSlide";
import PaginationDots from "@components/onboarding/PaginationDots";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import {
  EXAM_TYPES,
  ONBOARDING_SLIDES,
  TARGET_YEARS,
  type OnboardingSlideData,
} from "@screens/onboarding/onboarding.data";
import { completeOnboarding } from "@utils/storage";
import React, { useCallback, useRef, useState } from "react";
import {
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type ListRenderItemInfo,
} from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
} from "react-native-reanimated";

export default function OnBoarding() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width: itemWidth } = useWindowDimensions();

  const listRef = useRef<FlatList<OnboardingSlideData>>(null);
  const scrollX = useSharedValue(0);
  const [activeIndex, setActiveIndex] = useState(0);
  const [examType, setExamType] = useState<string | null>(null);
  const [targetYear, setTargetYear] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [showHint, setShowHint] = useState(false);

  const total = ONBOARDING_SLIDES.length;
  const isLast = activeIndex === total - 1;
  const canFinish = examType !== null && targetYear !== null;

  const handleScroll = useAnimatedScrollHandler((event) => {
    scrollX.value = event.contentOffset.x;
  });

  // keep activeIndex in sync on BOTH drag-release and momentum-settle —
  // momentum events alone can be missed, leaving the CTA stale
  const syncActiveIndex = useCallback(
    (event: { nativeEvent: { contentOffset: { x: number } } }) => {
      const index = Math.round(
        event.nativeEvent.contentOffset.x / itemWidth,
      );
      setActiveIndex((prev) => (prev === index ? prev : index));
    },
    [itemWidth],
  );

  const scrollToIndex = useCallback((index: number) => {
    listRef.current?.scrollToIndex({ index, animated: true });
  }, []);

  const handleFinish = useCallback(async () => {
    if (!canFinish || finishing) return;
    setFinishing(true);
    try {
      await completeOnboarding({ examType: examType!, targetYear: targetYear! });
      router.replace("/login");
    } catch {
      setFinishing(false);
    }
  }, [canFinish, examType, finishing, router, targetYear]);

  // skip personalization entirely — jump straight to auth with defaults
  const handleSkip = useCallback(async () => {
    if (finishing) return;
    setFinishing(true);
    try {
      await completeOnboarding({});
      router.replace("/login");
    } catch {
      setFinishing(false);
    }
  }, [finishing, router]);

  const handleNext = useCallback(() => {
    if (isLast) {
      if (!canFinish) {
        setShowHint(true);
        return;
      }
      setShowHint(false);
      void handleFinish();
    } else {
      setShowHint(false);
      scrollToIndex(activeIndex + 1);
    }
  }, [activeIndex, canFinish, handleFinish, isLast, scrollToIndex]);

  // hide the hint as soon as both answers are in
  React.useEffect(() => {
    if (canFinish) setShowHint(false);
  }, [canFinish]);

  const renderItem = useCallback(
    ({ item, index }: ListRenderItemInfo<OnboardingSlideData>) => (
      <View style={{ width: itemWidth }}>
        <OnboardingSlide
          slide={item}
          index={index}
          scrollX={scrollX}
          itemWidth={itemWidth}
          // slides with a feature list need the compact hero or the list
          // runs off the bottom of the screen
          compact={item.kind === "personalize" || Boolean(item.features?.length)}
        >
          {item.kind === "personalize" ? (
            <ScrollView
              style={styles.personalizeScroll}
              contentContainerStyle={styles.personalize}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
            >
              <OptionSelector
                label="What are you preparing for?"
                options={EXAM_TYPES}
                value={examType}
                onChange={(value) => {
                  setExamType(value);
                  setShowHint(false);
                }}
              />
              <OptionSelector
                label="What is your target exam year?"
                options={TARGET_YEARS}
                value={targetYear}
                onChange={(value) => {
                  setTargetYear(value);
                  setShowHint(false);
                }}
              />
            </ScrollView>
          ) : item.features && item.features.length > 0 ? (
            <ScrollView
              style={styles.featuresScroll}
              contentContainerStyle={styles.features}
              showsVerticalScrollIndicator={false}
              nestedScrollEnabled
            >
              {item.features.map((feature) => (
                <FeatureRow
                  key={feature.label}
                  emoji={feature.emoji}
                  label={feature.label}
                />
              ))}
            </ScrollView>
          ) : null}
        </OnboardingSlide>
      </View>
    ),
    [examType, itemWidth, scrollX, targetYear],
  );

  return (
    <View style={[styles.container, { paddingTop: insets.top }]}>
      <View style={styles.topBar}>
        <View style={styles.stepPill}>
          <Text style={styles.stepText}>
            Step {activeIndex + 1} of {total}
          </Text>
        </View>
        <Pressable
          onPress={() => void handleSkip()}
          disabled={finishing}
          style={({ pressed }) => [
            styles.skipButton,
            (pressed || finishing) && { opacity: 0.5 },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Skip onboarding"
        >
          <Text style={styles.skipText}>Skip</Text>
        </Pressable>
      </View>

      <Animated.FlatList
        ref={listRef}
        data={ONBOARDING_SLIDES}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onScroll={handleScroll}
        scrollEventThrottle={16}
        getItemLayout={(_, index) => ({
          length: itemWidth,
          offset: itemWidth * index,
          index,
        })}
        onMomentumScrollEnd={syncActiveIndex}
        onScrollEndDrag={syncActiveIndex}
      />

      <View style={[styles.footer, { paddingBottom: insets.bottom + 30 }]}>
        {isLast && !canFinish ? (
          <Text style={styles.hintText}>
            Choose what you're preparing for and your target year to continue
          </Text>
        ) : null}
        <PaginationDots count={total} scrollX={scrollX} itemWidth={itemWidth} />
        <View style={styles.controls}>
          {activeIndex > 0 ? (
            <Pressable
              onPress={() => scrollToIndex(activeIndex - 1)}
              style={({ pressed }) => [styles.backButton, pressed && { opacity: 0.6 }]}
              accessibilityRole="button"
              accessibilityLabel="Previous slide"
            >
              <Text style={styles.backIcon}>‹</Text>
            </Pressable>
          ) : (
            <View style={styles.backSpacer} />
          )}
          <View style={styles.ctaWrapper}>
            <PrimaryButton
              label={
                isLast && !canFinish
                  ? finishing
                    ? "Starting..."
                    : "Start Learning 🚀"
                  : ONBOARDING_SLIDES[activeIndex].ctaLabel
              }
              onPress={handleNext}
              disabled={finishing}
            />
          </View>
        </View>
      </View>
    </View>
  );
}

function FeatureRow({ emoji, label }: { emoji: string; label: string }) {
  return (
    <View style={styles.featureRow}>
      <View style={styles.featureEmojiWrap}>
        <Text allowFontScaling={false} style={styles.featureEmoji}>
          {emoji}
        </Text>
      </View>
      <Text style={styles.featureLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 24,
    paddingTop: 10,
    minHeight: 48,
  },
  stepPill: {
    backgroundColor: Colors.softBackground,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    alignSelf: "flex-start",
  },
  stepText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12,
    color: Colors.primaryDark,
  },
  hintText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12.5,
    textAlign: "center",
    color: "#B45309",
    backgroundColor: "#FEF3C7",
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 7,
    overflow: "hidden",
  },
  personalizeScroll: {
    width: "100%",
    flexShrink: 1,
  },
  personalize: {
    width: "100%",
    gap: 18,
    marginTop: 14,
    paddingBottom: 8,
  },
  skipButton: {
    marginLeft: "auto",
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  skipText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.textMuted,
  },
  featuresScroll: {
    width: "100%",
    flexShrink: 1,
  },
  features: {
    width: "100%",
    gap: 10,
    marginTop: 20,
    paddingBottom: 8,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    backgroundColor: Colors.chipBackground,
    borderColor: Colors.border,
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  featureEmojiWrap: {
    width: 34,
    height: 34,
    borderRadius: 12,
    backgroundColor: "#E3EFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  featureEmoji: {
    fontSize: 17,
  },
  featureLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14.5,
    color: Colors.textPrimary,
    flexShrink: 1,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 12,
    gap: 16,
  },
  controls: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
  },
  backButton: {
    width: 56,
    height: 56,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  backIcon: {
    fontSize: 30,
    lineHeight: 34,
    color: Colors.textPrimary,
    marginTop: -2,
  },
  backSpacer: {
    width: 0,
  },
  ctaWrapper: {
    flex: 1,
  },
});
