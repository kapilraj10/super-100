import { Colors } from "@constants/Colors";
import { Ionicons } from "@expo/vector-icons";
import React, { useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type TextInputInstance,
} from "react-native";

interface TextFieldProps extends TextInputProps {
  label: string;
  error?: string | null;
  secureTextEntry?: boolean;
  icon?: keyof typeof Ionicons.glyphMap;
  ref?: React.Ref<TextInputInstance>;
}

export default function TextField({
  label,
  error,
  secureTextEntry = false,
  icon,
  ref,
  style,
  ...inputProps
}: TextFieldProps) {
  const [hidden, setHidden] = useState(secureTextEntry);
  const [focused, setFocused] = useState(false);

  const iconColor = error
    ? Colors.danger
    : focused
      ? Colors.primary
      : "#8FA3BA";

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
        {icon ? (
          <Ionicons name={icon} size={19} color={iconColor} style={styles.icon} />
        ) : null}
        <TextInput
          {...inputProps}
          ref={ref}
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
            <Ionicons
              name={hidden ? "eye-outline" : "eye-off-outline"}
              size={20}
              color={Colors.textMuted}
              style={styles.toggle}
            />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <View style={styles.errorRow}>
          <Ionicons name="alert-circle" size={13} color={Colors.danger} />
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 7,
  },
  label: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  inputWrap: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 16,
    backgroundColor: Colors.chipBackground,
    paddingHorizontal: 14,
    minHeight: 54,
  },
  inputWrapFocused: {
    borderColor: Colors.primary,
    backgroundColor: Colors.background,
  },
  inputWrapError: {
    borderColor: Colors.danger,
  },
  icon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    fontFamily: "Nunito_400Regular",
    fontSize: 15.5,
    color: Colors.textPrimary,
    paddingVertical: 14,
  },
  toggle: {
    paddingLeft: 10,
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  errorText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    color: Colors.danger,
  },
});
