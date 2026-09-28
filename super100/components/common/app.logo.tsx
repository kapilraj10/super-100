import React from "react";
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

// cropped from icon-transparent.png so the mark fills its box
const LOGO = require("../../assets/images/logo.png");
const LOGO_ASPECT = 666 / 410;

interface AppLogoProps {
  width?: number;
  style?: StyleProp<ViewStyle>;
}

export default function AppLogo({ width = 200, style }: AppLogoProps) {
  return (
    <View style={style}>
      <Image
        source={LOGO}
        style={[styles.image, { width, height: width / LOGO_ASPECT }]}
        resizeMode="contain"
        accessibilityRole="image"
        accessibilityLabel="Super 100 — CEE Preparation"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  image: {
    alignSelf: "center",
  },
});
