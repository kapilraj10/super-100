import { ErrorState, LoadingView } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import React, { useCallback, useEffect, useState } from "react";
import {
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { WebView } from "react-native-webview";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useVideoPlayer, VideoView, VideoSource } from "expo-video";

import {
  Course,
  CourseLinkedLiveClass,
  CoursePaymentStatus,
  CourseResources,
  fetchCourseDetail,
  fetchCoursePaymentStatus,
  fetchCourseResources,
  resolveVideoSource,
} from "@utils/api";
import { useAuth } from "@hooks/useAuth";

const PLACEHOLDER_IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

// Google blocks OAuth in WebViews that identify as WebView — presenting a
// standard Chrome UA lets the in-meeting Google sign-in work
const BROWSER_USER_AGENT =
  "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Mobile Safari/537.36";

/** pre-identify the participant and strip any app-redirect fragments */
function buildJoinUrl(url: string, displayName?: string): string {
  const base = url.split("#")[0];
  if (!displayName) return base;
  return `${base}#userInfo.displayName=${encodeURIComponent(displayName)}`;
}

function shouldLoadInApp(requestUrl: string): boolean {
  const blocked = [
    "intent://",
    "mailto:",
    "tel:",
    "market://",
    "org.jitsi.meet://",
  ];
  return !blocked.some((scheme) => requestUrl.startsWith(scheme));
}

function formatWhen(iso: string): string {
  const date = new Date(iso);
  return date.toLocaleString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// hint ExoPlayer/Media3 for HLS manifests (same as the course player screen)
function toDemoVideoSource(url: string): VideoSource {
  if (/\.m3u8(\?|#|$)/i.test(url)) {
    return { uri: url, contentType: "hls" };
  }
  return url;
}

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
  const [resources, setResources] = useState<CourseResources | null>(null);
  const [activeClass, setActiveClass] = useState<CourseLinkedLiveClass | null>(
    null,
  );
  const [demoSource, setDemoSource] = useState<string | null>(null);
  const { user } = useAuth();

  // standalone player for the pre-purchase demo preview
  const demoPlayer = useVideoPlayer(null, (p) => {
    p.loop = false;
  });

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

  const loadResources = useCallback(async () => {
    if (!courseId) return;
    try {
      const data = await fetchCourseResources(courseId);
      setResources(data);
    } catch {
      // resources are an enhancement — keep showing whatever we last loaded
    }
  }, [courseId]);

  useEffect(() => {
    void load();
    void loadResources();
  }, [load, loadResources]);

  // resolve a playable stream for the demo video so it can be previewed before
  // buying. direct mp4/m3u8 urls play immediately; VdoCipher ids are exchanged
  // server-side and resolve-video-url is optional-auth so logged-out visitors
  // can watch the demo too.
  useEffect(() => {
    if (!course?.demoUrl) return;
    let cancelled = false;
    void (async () => {
      try {
        const url = await resolveVideoSource(course.demoUrl);
        if (!cancelled && url) setDemoSource(url);
      } catch {
        // fall back to the static thumbnail
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [course?.demoUrl]);

  useEffect(() => {
    if (!demoSource) return;
    void demoPlayer.replaceAsync(toDemoVideoSource(demoSource));
  }, [demoSource, demoPlayer]);

  // refresh payment state every time the screen gains focus so a
  // just-approved payment flips the CTA to "Start Learning"
  const refreshPayStatus = useCallback(async () => {
    if (!courseId || !user) return;
    try {
      const status = await fetchCoursePaymentStatus(courseId);
      setPayStatus(status.status);
      setRejectionReason(status.rejectionReason ?? null);
      if (status.status === "OWNED") {
        await loadResources();
      }
    } catch {
      // unauthenticated or transient failure — keep the optimistic default
      setPayStatus(null);
    }
  }, [courseId, user, loadResources]);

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

  // full-screen in-app meeting view for a linked live class
  if (activeClass?.joinUrl) {
    return (
      <View style={styles.meetingScreen}>
        <View style={[styles.meetingBar, { paddingTop: insets.top + 8 }]}>
          <Text style={styles.meetingTitle} numberOfLines={1}>
            {activeClass.title}
          </Text>
          <Pressable
            style={styles.leaveButton}
            onPress={() => setActiveClass(null)}
          >
            <Text style={styles.leaveText}>Leave</Text>
          </Pressable>
        </View>
        <WebView
          source={{ uri: buildJoinUrl(activeClass.joinUrl, user?.name) }}
          userAgent={BROWSER_USER_AGENT}
          onShouldStartLoadWithRequest={(request) =>
            shouldLoadInApp(request.url)
          }
          style={styles.webview}
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          javaScriptEnabled
          domStorageEnabled
          sharedCookiesEnabled
          thirdPartyCookiesEnabled
          startInLoadingState
          renderLoading={() => (
            <View style={styles.webviewLoading}>
              <Text style={styles.webviewLoadingText}>Connecting…</Text>
            </View>
          )}
        />
      </View>
    );
  }

  const linkedLive = resources?.liveClasses ?? [];
  const linkedQuizzes = resources?.quizzes ?? [];
  const hasLinked =
    linkedLive.length > 0 ||
    linkedQuizzes.length > 0 ||
    (resources?.totals?.liveClasses ?? 0) > 0 ||
    (resources?.totals?.quizzes ?? 0) > 0;

  const handleOpenLiveClass = (liveClass: CourseLinkedLiveClass) => {
    if (!liveClass.unlocked) return;
    if (liveClass.joinUrl && liveClass.status !== "cancelled") {
      setActiveClass(liveClass);
    }
  };

  const handleOpenQuiz = (quizId: string, unlocked: boolean) => {
    if (!unlocked) return;
    router.push(`/(routes)/quiz-details/${quizId}`);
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
        {demoSource ? (
          <View style={styles.previewWrap}>
            <VideoView
              player={demoPlayer}
              style={styles.previewVideo}
              nativeControls
              contentFit="contain"
              fullscreenOptions={{ enable: true }}
            />
            <View style={styles.previewChip} pointerEvents="none">
              <Ionicons name="play" size={10} color="#FFFFFF" />
              <Text style={styles.previewChipText}>Demo Preview</Text>
            </View>
          </View>
        ) : (
          <Image
            source={{ uri: course.thumbnail?.url || PLACEHOLDER_IMAGE }}
            style={styles.thumbnail}
            resizeMode="cover"
          />
        )}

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

        {hasLinked ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Included in this course</Text>
            {!owned && !isFree ? (
              <Text style={styles.lockHint}>
                Buy this course to unlock live classes and quizzes.
              </Text>
            ) : null}

            {linkedLive.length > 0 ? (
              <View style={styles.resourceGroup}>
                <Text style={styles.resourceLabel}>
                  Live classes ({linkedLive.length})
                </Text>
                {linkedLive.map((liveClass) => {
                  const unlocked = liveClass.unlocked;
                  const joinable =
                    unlocked &&
                    Boolean(liveClass.joinUrl) &&
                    liveClass.status !== "cancelled";
                  return (
                    <Pressable
                      key={liveClass._id}
                      style={styles.resourceRow}
                      onPress={() => handleOpenLiveClass(liveClass)}
                      disabled={!joinable}
                    >
                      <View style={styles.resourceIcon}>
                        <Ionicons
                          name={unlocked ? "videocam" : "lock-closed"}
                          size={16}
                          color={unlocked ? Colors.primaryDark : "#94A3B8"}
                        />
                      </View>
                      <View style={styles.resourceBody}>
                        <Text style={styles.resourceTitle}>
                          {liveClass.title}
                        </Text>
                        <Text style={styles.resourceMeta}>
                          {formatWhen(liveClass.scheduledAt)} ·{" "}
                          {liveClass.durationMinutes} min
                        </Text>
                      </View>
                      <Ionicons
                        name={unlocked ? "chevron-forward" : "lock-closed"}
                        size={16}
                        color={unlocked ? Colors.primaryDark : "#CBD5E1"}
                      />
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {linkedQuizzes.length > 0 ? (
              <View style={styles.resourceGroup}>
                <Text style={styles.resourceLabel}>
                  Quizzes ({linkedQuizzes.length})
                </Text>
                {linkedQuizzes.map((quiz) => {
                  const unlocked = quiz.unlocked;
                  return (
                    <Pressable
                      key={quiz._id}
                      style={styles.resourceRow}
                      onPress={() => handleOpenQuiz(quiz._id, unlocked)}
                      disabled={!unlocked}
                    >
                      <View style={styles.resourceIcon}>
                        <Ionicons
                          name={unlocked ? "help-circle" : "lock-closed"}
                          size={16}
                          color={unlocked ? Colors.primaryDark : "#94A3B8"}
                        />
                      </View>
                      <View style={styles.resourceBody}>
                        <Text style={styles.resourceTitle}>{quiz.title}</Text>
                        <Text style={styles.resourceMeta}>
                          {quiz.category} · {quiz.questionCount ?? 0} questions
                          · {quiz.durationMinutes} min
                        </Text>
                      </View>
                      <Ionicons
                        name={unlocked ? "chevron-forward" : "lock-closed"}
                        size={16}
                        color={unlocked ? Colors.primaryDark : "#CBD5E1"}
                      />
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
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
  previewWrap: {
    position: "relative",
  },
  previewVideo: {
    width: "100%",
    height: 190,
    borderRadius: 18,
    backgroundColor: "#000000",
  },
  previewChip: {
    position: "absolute",
    top: 10,
    right: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(11,31,58,0.75)",
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  previewChipText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 10,
    color: "#FFFFFF",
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
  lockHint: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12.5,
    lineHeight: 18,
    color: "#B45309",
    backgroundColor: "#FEF3C7",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  resourceGroup: {
    gap: 8,
  },
  resourceLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 12.5,
    color: Colors.textMuted,
    marginTop: 2,
  },
  resourceRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: Colors.softBackground,
    borderRadius: 12,
    padding: 11,
  },
  resourceIcon: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  resourceBody: {
    flex: 1,
    gap: 2,
  },
  resourceTitle: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  resourceMeta: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  meetingScreen: {
    flex: 1,
    backgroundColor: "#000000",
  },
  meetingBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingBottom: 10,
    backgroundColor: Colors.background,
  },
  meetingTitle: {
    flex: 1,
    marginRight: 10,
    fontFamily: "Raleway_700Bold",
    fontSize: 15,
    color: Colors.textPrimary,
  },
  leaveButton: {
    backgroundColor: "#DC2626",
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  leaveText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: "#FFFFFF",
  },
  webview: {
    flex: 1,
  },
  webviewLoading: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: "#000000",
    alignItems: "center",
    justifyContent: "center",
  },
  webviewLoadingText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 14,
    color: "#FFFFFF",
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
