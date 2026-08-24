import { ErrorState, LoadingView } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import React, { useCallback, useEffect, useState } from "react";
import {
  Image,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import {
  Course,
  CoursePaymentStatus,
  fetchCourseDetail,
  fetchCoursePaymentStatus,
} from "@utils/api";
import { useAuth } from "@hooks/useAuth";

const PLACEHOLDER_IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

export default function CourseDetailsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const courseId = Array.isArray(params.id) ? params.id[0] : params.id;

  const [course, setCourse] = useState<Course | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [payStatus, setPayStatus] = useState<CoursePaymentStatus | null>(null);
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const { user } = useAuth();

  const load = useCallback(async () => {
    if (!courseId) return;
    setError(null);
    try {
      const data = await fetchCourseDetail(courseId);
      setCourse(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load this course.",
      );
    } finally {
      setLoading(false);
    }
  }, [courseId]);

  useEffect(() => {
    void load();
  }, [load]);

  // refresh payment state every time the screen gains focus so a
  // just-approved payment flips the CTA to "Start Learning"
  const refreshPayStatus = useCallback(async () => {
    if (!courseId || !user) return;
    try {
      const status = await fetchCoursePaymentStatus(courseId);
      setPayStatus(status.status);
      setRejectionReason(status.rejectionReason ?? null);
    } catch {
      // unauthenticated or transient failure — keep the optimistic default
      setPayStatus(null);
    }
  }, [courseId, user]);

  useFocusEffect(
    useCallback(() => {
      void refreshPayStatus();
      return undefined;
    }, [refreshPayStatus])
  );

  if (loading) return <LoadingView label="Loading course..." />;

  if (error || !course) {
    return <ErrorState message={error ?? "Course not found."} onRetry={() => void load()} />;
  }

  const isFree = Number(course.price) === 0;
  // CTA reflects the real purchase state: owned → open the player,
  // pending verification → disabled, otherwise → QR payment flow
  const owned = isFree || payStatus === "OWNED";
  const pendingPayment = !isFree && payStatus === "PENDING";
  const ctaLabel = owned
    ? "Start Learning"
    : pendingPayment
      ? "Pending Verification ⏳"
      : "Pay & Enroll";

  const handleCta = () => {
    if (owned) {
      router.push(`/(routes)/course-player/${course._id}`);
      return;
    }
    if (pendingPayment) return;
    router.push(`/(routes)/pay/${course._id}`);
  };

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Course"
        subtitle={course.categories || "Course details"}
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: insets.bottom + 110 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Image
          source={{ uri: course.thumbnail?.url || PLACEHOLDER_IMAGE }}
          style={styles.thumbnail}
          resizeMode="cover"
        />

        <Text style={styles.name}>{course.name}</Text>

        <View style={styles.metaChips}>
          <View style={styles.chip}>
            <Ionicons name="layers-outline" size={12} color={Colors.primaryDark} />
            <Text style={styles.chipText}>{course.level || "All levels"}</Text>
          </View>
          <View style={styles.chip}>
            <Ionicons name="star" size={12} color="#F5A623" />
            <Text style={styles.chipText}>{course.ratings ?? 0}</Text>
          </View>
          <View style={[styles.chip, isFree && styles.chipFree]}>
            <Ionicons
              name="pricetag-outline"
              size={12}
              color={isFree ? "#1B7F4D" : Colors.primaryDark}
            />
            <Text style={[styles.chipText, isFree && styles.chipTextFree]}>
              {isFree ? "Free" : `Rs. ${course.price}`}
            </Text>
          </View>
        </View>

        {course.description ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>About</Text>
            <Text style={styles.bodyText}>{course.description}</Text>
          </View>
        ) : null}

        {(course.benefits?.length ?? 0) > 0 ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>What you'll learn</Text>
            {course.benefits!.map((benefit, i) => (
              <View key={i} style={styles.listRow}>
                <Ionicons name="checkmark-circle" size={15} color="#1B7F4D" />
                <Text style={styles.listText}>{benefit.title}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {(course.prerequisites?.length ?? 0) > 0 ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Prerequisites</Text>
            {course.prerequisites!.map((pre, i) => (
              <View key={i} style={styles.listRow}>
                <Ionicons name="flag-outline" size={15} color={Colors.primaryDark} />
                <Text style={styles.listText}>{pre.title}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {(course.reviews?.length ?? 0) > 0 ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Reviews</Text>
            {course.reviews!.slice(0, 3).map((review, i) => (
              <View key={i} style={styles.reviewRow}>
                <View style={styles.reviewHead}>
                  <Text style={styles.reviewName}>
                    {review.user?.name ?? "Student"}
                  </Text>
                  <View style={styles.starsRow}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Ionicons
                        key={star}
                        name={star <= review.rating ? "star" : "star-outline"}
                        size={11}
                        color="#F5A623"
                      />
                    ))}
                  </View>
                </View>
                <Text style={styles.reviewText}>{review.comment}</Text>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>

      <View
        style={[styles.ctaBar, { paddingBottom: Math.max(insets.bottom, 14) + 10 }]}
      >
        {payStatus === "REJECTED" && rejectionReason ? (
          <Text style={styles.rejectionHint}>
            Last payment rejected: {rejectionReason} — you can pay again.
          </Text>
        ) : null}
        <PrimaryButton
          label={ctaLabel}
          onPress={handleCta}
          disabled={pendingPayment}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  content: {
    padding: 16,
    gap: 16,
  },
  thumbnail: {
    width: "100%",
    height: 190,
    borderRadius: 18,
    backgroundColor: Colors.chipBackground,
  },
  name: {
    fontFamily: "Raleway_700Bold",
    fontSize: 21,
    lineHeight: 28,
    color: Colors.textPrimary,
  },
  metaChips: {
    flexDirection: "row",
    gap: 8,
    flexWrap: "wrap",
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: Colors.background,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  chipFree: {
    borderColor: "#BFE6CF",
    backgroundColor: "#EFFAF3",
  },
  chipText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12,
    color: Colors.primaryDark,
  },
  chipTextFree: {
    color: "#1B7F4D",
  },
  sectionCard: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 15,
    gap: 9,
  },
  sectionTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 15,
    color: Colors.textPrimary,
    marginBottom: 2,
  },
  bodyText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13.5,
    lineHeight: 21,
    color: Colors.textMuted,
  },
  listRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  listText: {
    flex: 1,
    fontFamily: "Nunito_400Regular",
    fontSize: 13.5,
    color: Colors.textMuted,
  },
  reviewRow: {
    gap: 3,
    paddingBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F0F5FB",
  },
  reviewHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  reviewName: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: Colors.textPrimary,
  },
  starsRow: {
    flexDirection: "row",
    gap: 1.5,
  },
  reviewText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  rejectionHint: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12,
    lineHeight: 17,
    color: "#B91C1C",
    backgroundColor: "#FEF2F2",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
    marginBottom: 8,
  },
  ctaBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 16,
    paddingTop: 12,
    backgroundColor: "rgba(245,249,255,0.96)",
    borderTopWidth: 1,
    borderTopColor: Colors.border,
  },
});
