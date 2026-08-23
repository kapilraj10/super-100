import React from "react";
import { FlatList, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { useTheme } from "@/context/theme.context";

import WelcomeHeader from "@/components/home/welcome.header";
import HomeBanner from "@/components/home/home.banner";
import GradiantText from "@/components/common/gradient.text";
import SkeltonLoader from "@/utils/skelton";
import CourseCard from "@/components/cards/course.card";

import {
  fontSizes,
  windowHeight,
  windowWidth,
} from "@/themes/app.constant";

import { scale, verticalScale } from "react-native-size-matters";
import useGetCourses from "@/hooks/fetch/useGetCourses";

export default function HomeScreen() {
  const { theme } = useTheme();
  const { courses, loading } = useGetCourses();

  const isDark = theme.dark;

  return (
    <LinearGradient
      colors={
        isDark
          ? ["#180D41", "#2A2D32", "#131313"]
          : ["#FFFFFF", "#F7F7F7"]
      }
      start={{ x: 0, y: 0 }}
      end={{ x: 0, y: 1 }}
      style={[
        styles.container,
        {
          backgroundColor: isDark ? "#101010" : "#FFFFFF",
        },
      ]}
    >
      <WelcomeHeader />

      <View style={styles.content}>
        {loading ? (
          <View style={styles.loaderContainer}>
            <SkeltonLoader />
            <SkeltonLoader />
          </View>
        ) : (
          <FlatList
            data={courses || []}
            keyExtractor={(item) => String(item.id)}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => <CourseCard item={item} />}
            ListHeaderComponent={
              <View>
                <HomeBanner />

                <View
                  style={[
                    styles.sectionHeader,
                    {
                      marginTop: verticalScale(-25),
                    },
                  ]}
                >
                  {/* Popular Courses Title */}
                  <View style={styles.titleRow}>
                    <Text
                      style={[
                        styles.title,
                        {
                          color: isDark ? "#FFFFFF" : "#000000",
                        },
                      ]}
                    >
                      Popular
                    </Text>

                    <GradiantText
                      text="Courses"
                      styles={{
                        fontSize: fontSizes.FONT35,
                        fontFamily: "Poppins_500Medium",
                        paddingLeft: scale(5),
                      }}
                    />
                  </View>

                  {/* Description */}
                  <View style={styles.descriptionRow}>
                    <View style={styles.greenDot} />

                    <Text
                      style={[
                        styles.description,
                        {
                          color: isDark ? "#FFFFFF" : "#000000",
                        },
                      ]}
                    >
                      our comprehensive project based courses
                    </Text>
                  </View>
                </View>
              </View>
            }
            ListEmptyComponent={
              <View style={styles.emptyContainer}>
                <Text
                  style={[
                    styles.emptyText,
                    {
                      color: isDark ? "#FFFFFF" : "#000000",
                    },
                  ]}
                >
                  No courses available yet!
                </Text>
              </View>
            }
            ListFooterComponent={
              <View
                style={{
                  height: isDark ? verticalScale(60) : verticalScale(10),
                }}
              />
            }
          />
        )}
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },

  content: {
    flex: 1,
  },

  loaderContainer: {
    flex: 1,
    paddingHorizontal: scale(8),
  },

  listContent: {
    paddingHorizontal: scale(8),
    paddingBottom: verticalScale(10),
  },

  sectionHeader: {
    marginHorizontal: windowWidth(20),
  },

  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: windowHeight(5),
  },

  title: {
    fontSize: fontSizes.FONT35,
    fontFamily: "Poppins_500Medium",
  },

  descriptionRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: verticalScale(2),
  },

  greenDot: {
    width: windowWidth(15),
    height: windowWidth(15),
    borderRadius: 100,
    backgroundColor: "#12BB70",
  },

  description: {
    flex: 1,
    fontFamily: "Poppins_400Regular",
    fontSize: fontSizes.FONT18,
    paddingLeft: windowWidth(5),
  },

  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: verticalScale(40),
  },

  emptyText: {
    fontFamily: "Poppins_400Regular",
    fontSize: fontSizes.FONT16,
  },
});