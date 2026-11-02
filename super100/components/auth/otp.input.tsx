import { Colors } from "@constants/Colors";
import React, { useRef, useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputInstance } from "react-native";

interface OtpInputProps {
  length: number;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  onComplete?: (value: string) => void;
}

// N separate boxes backed by one hidden input, so paste / SMS autofill and
// backspace behave like a normal text field
export default function OtpInput({
  length,
  value,
  onChange,
  error,
  onComplete,
}: OtpInputProps) {
  const inputRef = useRef<TextInputInstance>(null);
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.group}>
      <Pressable style={styles.row} onPress={() => inputRef.current?.focus()}>
        {Array.from({ length }, (_, index) => {
          const digit = value[index] ?? "";
          const isCurrent = focused && index === Math.min(value.length, length - 1);
          return (
            <View
              key={index}
              style={[
                styles.box,
                digit ? styles.boxFilled : null,
                isCurrent ? styles.boxActive : null,
                error ? styles.boxError : null,
              ]}
            >
              <Text allowFontScaling={false} style={styles.digit}>
                {digit}
              </Text>
            </View>
          );
        })}
      </Pressable>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(text) => {
          const next = text.replace(/[^0-9]/g, "").slice(0, length);
          onChange(next);
          if (next.length === length) onComplete?.(next);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        keyboardType="number-pad"
        textContentType="oneTimeCode"
        autoComplete="one-time-code"
        maxLength={length}
        autoFocus
        caretHidden
        style={styles.hidden}
      />
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 8,
  },
  row: {
    flexDirection: "row",
    justifyContent: "center",
    gap: 12,
  },
  box: {
    width: 58,
    height: 64,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: Colors.border,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  boxFilled: {
    backgroundColor: Colors.background,
    borderColor: "#9CC8F5",
  },
  boxActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.background,
  },
  boxError: {
    borderColor: Colors.danger,
  },
  digit: {
    fontFamily: "Raleway_700Bold",
    fontSize: 26,
    color: Colors.textPrimary,
  },
  hidden: {
    position: "absolute",
    width: 1,
    height: 1,
    opacity: 0,
  },
  errorText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    color: Colors.danger,
    textAlign: "center",
  },
});
