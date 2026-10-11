import { Colors } from "@constants/Colors";
import type { OnboardingSlideData } from "@screens/onboarding/onboarding.data";
import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import Animated, {
  FadeInDown,
  interpolate,
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";

interface OnboardingSlideProps {
  slide: OnboardingSlideData;
  index: number;
  scrollX: SharedValue<number>;
  itemWidth: number;
  /** tighter layout for slides carrying interactive content */
  compact?: boolean;
  children?: React.ReactNode;
}

export default function OnboardingSlide({
  slide,
  index,
  scrollX,
  itemWidth,
  compact = false,
  children,
}: OnboardingSlideProps) {
  const illustrationStyle = useAnimatedStyle(() => {
    const distance = scrollX.value / itemWidth - index;
    return {
      transform: [{ translateX: interpolate(distance, [-1, 0, 1], [48, 0, -48]) }],
      opacity: interpolate(Math.abs(distance), [0, 1], [1, 0.35], "clamp"),
    };
  });

  const contentStyle = useAnimatedStyle(() => {
    const distance = scrollX.value / itemWidth - index;
    return {
      transform: [{ translateX: interpolate(distance, [-1, 0, 1], [-28, 0, 28]) }],
      opacity: interpolate(Math.abs(distance), [0, 0.85], [1, 0], "clamp"),
    };
  });

  const entering = FadeInDown.springify().damping(18);

  return (
    <View style={styles.slide}>
      <Animated.View
        style={[
          styles.illustrationWrap,
          compact && styles.illustrationCompact,
          illustrationStyle,
        ]}
      >
        <View style={[styles.decorCircleLarge, compact && styles.decorCircleLargeCompact]} />
        <View style={[styles.decorCircleSmall, compact && styles.decorCircleSmallCompact]} />

        <LinearGradient
          colors={["#EAF4FF", "#D6EAFF"]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[styles.heroCard, compact && styles.heroCardCompact]}
        >
          <Text
            allowFontScaling={false}
            style={[styles.heroEmoji, compact && styles.heroEmojiCompact]}
          >
            {slide.heroEmoji}
          </Text>
        </LinearGradient>

        {!compact ? (
          <>
            <View style={[styles.badge, styles.badgeLeft]}>
              <Text allowFontScaling={false} style={styles.badgeEmoji}>
                {slide.badgeEmojis[0]}
              </Text>
            </View>
            <View style={[styles.badge, styles.badgeRight]}>
              <Text allowFontScaling={false} style={styles.badgeEmoji}>
                {slide.badgeEmojis[1]}
              </Text>
            </View>
          </>
        ) : null}
      </Animated.View>

      <Animated.View style={[styles.content, compact && styles.contentCompact, contentStyle]}>
        <Animated.Text
          entering={entering.delay(60)}
          style={[styles.title, compact && styles.titleCompact]}
        >
          {slide.title}
        </Animated.Text>
        <Animated.Text
          entering={entering.delay(140)}
          style={[styles.description, compact && styles.descriptionCompact]}
        >
          {slide.description}
        </Animated.Text>
      </Animated.View>

      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  slide: {
    flex: 1,
    alignItems: "center",
    paddingHorizontal: 28,
    paddingTop: 12,
  },
  illustrationWrap: {
    width: 248,
    height: 248,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  decorCircleLarge: {
    position: "absolute",
    width: 232,
    height: 232,
    borderRadius: 116,
    backgroundColor: "rgba(32, 138, 239, 0.07)",
  },
  decorCircleSmall: {
    position: "absolute",
    top: -6,
    right: 6,
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: "rgba(32, 138, 239, 0.10)",
  },
  heroCard: {
    width: 188,
    height: 188,
    borderRadius: 94,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.primary,
    shadowOpacity: 0.22,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 6,
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.9)",
  },
  heroEmoji: {
    fontSize: 86,
  },
  badge: {
    position: "absolute",
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: Colors.background,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: Colors.primaryDeep,
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  badgeLeft: {
    left: 2,
    bottom: 26,
  },
  badgeRight: {
    right: 2,
    top: 22,
  },
  badgeEmoji: {
    fontSize: 26,
  },
  content: {
    alignItems: "center",
    marginTop: 34,
  },
  contentCompact: {
    marginTop: 16,
  },
  titleCompact: {
    fontSize: 22,
    lineHeight: 29,
  },
  descriptionCompact: {
    fontSize: 13.5,
    lineHeight: 20,
    marginTop: 8,
  },
  // the decor circles must shrink with the hero or they spill past the
  // compact box and get clipped under the top bar
  decorCircleLargeCompact: {
    width: 144,
    height: 144,
    borderRadius: 72,
  },
  decorCircleSmallCompact: {
    top: -2,
    right: 4,
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  illustrationCompact: {
    width: 150,
    height: 150,
    marginTop: 4,
  },
  heroCardCompact: {
    width: 118,
    height: 118,
    borderRadius: 59,
  },
  heroEmojiCompact: {
    fontSize: 54,
  },
  title: {
    fontFamily: "Raleway_700Bold",
    fontSize: 27,
    lineHeight: 36,
    color: Colors.textPrimary,
    textAlign: "center",
  },
  description: {
    fontFamily: "Nunito_400Regular",
    fontSize: 15.5,
    lineHeight: 25,
    color: Colors.textMuted,
    textAlign: "center",
    marginTop: 14,
    maxWidth: 320,
  },
});
