import {
  FlatList,
  SafeAreaView,
  ScrollView,
  View,
} from "react-native";
import React from "react";
import { useTheme } from "@/context/theme.context";
import { videoLessonsData } from "@/configs/constants";
import { verticalScale } from "react-native-size-matters";
import SourceCodeCard from "@/components/cards/source.code.card";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const TAB_BAR_HEIGHT = verticalScale(55);

export default function ResourcesScreen() {
  const { theme } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const bottomTabBarHeight = bottom + TAB_BAR_HEIGHT;

  return (
    <SafeAreaView
      style={{
        backgroundColor: theme.dark ? "#131313" : "#fff",
        flex: 1,
      }}
    >
        <View style={{ paddingBottom: bottomTabBarHeight - 20 }}>
          <FlatList
            data={videoLessonsData}
            renderItem={({ item }) => <SourceCodeCard item={item} />}
            showsVerticalScrollIndicator={false}
            style={{
              paddingTop: verticalScale(10),
            }}
          />
        </View>
    </SafeAreaView>
  );
}

