import { Colors } from "@constants/Colors";
import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

interface OptionSelectorProps {
  label: string;
  options: readonly string[];
  value: string | null;
  onChange: (value: string) => void;
}

export default function OptionSelector({
  label,
  options,
  value,
  onChange,
}: OptionSelectorProps) {
  return (
    <Animated.View entering={FadeIn.duration(250)} style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.optionsRow}>
        {options.map((option) => (
          <Chip
            key={option}
            option={option}
            selected={value === option}
            onSelect={() => onChange(option)}
          />
        ))}
      </View>
    </Animated.View>
  );
}

interface ChipProps {
  option: string;
  selected: boolean;
  onSelect: () => void;
}

function Chip({ option, selected, onSelect }: ChipProps) {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Pressable
      onPress={onSelect}
      onPressIn={() => (scale.value = withSpring(0.94, { damping: 18 }))}
      onPressOut={() => (scale.value = withSpring(1, { damping: 14 }))}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      style={[styles.chipOuter, option.length > 12 && styles.chipWide]}
    >
      <Animated.View
        style={[
          styles.chip,
          selected ? styles.chipSelected : styles.chipIdle,
          animatedStyle,
        ]}
      >
        <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
          {option}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: {
    width: "100%",
    gap: 12,
  },
  label: {
    fontFamily: "Nunito_700Bold",
    fontSize: 15,
    color: Colors.textPrimary,
  },
  optionsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
  },
  chipOuter: {
    minHeight: 46,
    justifyContent: "center",
  },
  chipWide: {
    width: "100%",
  },
  chip: {
    minHeight: 46,
    paddingHorizontal: 18,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },
  chipIdle: {
    backgroundColor: Colors.chipBackground,
    borderColor: Colors.border,
  },
  chipSelected: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primaryDark,
    shadowColor: Colors.primary,
    shadowOpacity: 0.3,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  chipText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.textPrimary,
    textAlign: "center",
  },
  chipTextSelected: {
    color: Colors.textOnPrimary,
  },
});
