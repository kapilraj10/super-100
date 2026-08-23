import { Colors } from "@constants/Colors";
import React, { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
} from "react-native";

interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string | null;
  secureTextEntry?: boolean;
}

export default function TextField({
  label,
  error,
  secureTextEntry = false,
  style,
  ...inputProps
}: TextFieldProps) {
  const [hidden, setHidden] = useState(secureTextEntry);
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={[
          styles.inputWrap,
          focused && styles.inputWrapFocused,
          error ? styles.inputWrapError : null,
        ]}
      >
        <TextInput
          {...inputProps}
          style={[styles.input, style]}
          secureTextEntry={secureTextEntry ? hidden : false}
          onFocus={(event) => {
            setFocused(true);
            inputProps.onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            inputProps.onBlur?.(event);
          }}
          placeholderTextColor="#9AA9BC"
        />
        {secureTextEntry ? (
          <Pressable
            onPress={() => setHidden((value) => !value)}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={hidden ? "Show password" : "Hide password"}
          >
            <Text allowFontScaling={false} style={styles.toggle}>
              {hidden ? "👁" : "🙈"}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 7,
  },
  label: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14,
    color: Colors.textPrimary,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 16,
    backgroundColor: Colors.chipBackground,
    paddingHorizontal: 16,
    minHeight: 54,
  },
  inputWrapFocused: {
    borderColor: Colors.primary,
    backgroundColor: Colors.background,
  },
  inputWrapError: {
    borderColor: "#E5484D",
  },
  input: {
    flex: 1,
    fontFamily: "Nunito_400Regular",
    fontSize: 15.5,
    color: Colors.textPrimary,
    paddingVertical: 14,
  },
  toggle: {
    fontSize: 18,
    paddingLeft: 10,
  },
  errorText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    color: "#E5484D",
  },
});
