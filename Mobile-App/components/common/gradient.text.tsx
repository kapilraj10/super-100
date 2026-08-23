import { StyleSheet, Text, View } from "react-native";
import React from "react";
import { LinearGradient } from "expo-linear-gradient";

export default function GradiantText({
  text,
  styles,
}: {
  text: string;
  styles: any;
}) {
  return (
    <View style={{ position: "relative" }}>
      <LinearGradient
        colors={["#6D55FE", "#8976FC"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Text
        style={[
          styles,
          {
            color: "#6D55FE",
          },
        ]}
      >
        {text}
      </Text>
    </View>
  );
}

const stylesExtra = StyleSheet.create({});
