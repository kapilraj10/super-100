import { Colors } from "@constants/Colors";
import React from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  type SharedValue,
} from "react-native-reanimated";

interface DotProps {
  index: number;
  scrollX: SharedValue<number>;
  itemWidth: number;
}

function Dot({ index, scrollX, itemWidth }: DotProps) {
  const animatedStyle = useAnimatedStyle(() => {
    const distance = scrollX.value / itemWidth - index;
    const active = Math.abs(distance) < 0.5;

    const width = interpolate(
      Math.abs(distance),
      [0, 1],
      [28, 10],
      "clamp",
    );

    const backgroundColor = interpolateColor(
      Math.min(Math.abs(distance), 1),
      [0, 1],
      [Colors.primary, Colors.dotInactive],
    );

    return {
      width,
      backgroundColor,
      opacity: active ? 1 : 0.7,
    };
  });

  return <Animated.View style={[styles.dot, animatedStyle]} />;
}

interface PaginationDotsProps {
  count: number;
  scrollX: SharedValue<number>;
  itemWidth: number;
}

export default function PaginationDots({
  count,
  scrollX,
  itemWidth,
}: PaginationDotsProps) {
  return (
    <View style={styles.row}>
      {Array.from({ length: count }, (_, i) => (
        <Dot key={i} index={i} scrollX={scrollX} itemWidth={itemWidth} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  dot: {
    height: 10,
    borderRadius: 5,
  },
});
