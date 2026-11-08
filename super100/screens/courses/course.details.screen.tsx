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
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useVideoPlayer, VideoView, VideoSource } from "expo-video";
import WebLessonPlayer, { type WebLessonSource } from "@components/courses/web.lesson.player";

import {
  BatchSubjectsData,
  fetchBatchSubjects,
  Course,
  CourseLinkedLiveClass,
  CoursePaymentStatus,
  CourseResources,
  fetchCourseDetail,
  fetchCoursePaymentStatus,
  fetchCourseResources,
  fetchVdoCipherPlayback,
  lessonVideoKind,
  resolveVideoSource,
  youTubeVideoId,
} from "@utils/api";
import { useAuth } from "@hooks/useAuth";

const PLACEHOLDER_IMAGE =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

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
  // subjects already owned from earlier single-subject purchases
  const [ownedSubjects, setOwnedSubjects] = useState<string[]>([]);
  const [payableCourse, setPayableCourse] = useState<number | null>(null);
  const [resources, setResources] = useState<CourseResources | null>(null);
  const [batchSubjects, setBatchSubjects] = useState<BatchSubjectsData | null>(null);
  const [demoSource, setDemoSource] = useState<string | null>(null);
  // VdoCipher (DRM) / YouTube demos can't play in expo-video — WebView instead
  const [demoWebSource, setDemoWebSource] = useState<WebLessonSource | null>(null);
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

  // subject cards (lock state is per viewer, so reload on focus too)
  const loadBatchSubjects = useCallback(async () => {
    if (!courseId) return;
    try {
      setBatchSubjects(await fetchBatchSubjects(courseId));
    } catch {
      // older courses without subjects — section stays hidden
    }
  }, [courseId]);

  useEffect(() => {
    void load();
    void loadResources();
  }, [load, loadResources]);

  // resolve a playable source for the demo video so it can be previewed before
  // buying, the same way the lesson player does: uploaded/direct files play in
  // expo-video; VdoCipher ids (Widevine DRM) and YouTube links play in the
  // WebView player. getVdoCipherOTP needs no login, so visitors can watch too.
  useEffect(() => {
    const demoUrl = course?.demoUrl?.trim();
    if (!demoUrl) return;
    let cancelled = false;
    void (async () => {
      try {
        const kind = lessonVideoKind(demoUrl);
        let web: WebLessonSource | null = null;
        let direct: string | null = null;
        if (kind === "youtube") {
          const videoId = youTubeVideoId(demoUrl);
          if (videoId) web = { kind: "youtube", videoId };
        } else if (kind === "vdocipher") {
          web = { kind: "vdocipher", ...(await fetchVdoCipherPlayback(demoUrl)) };
        } else {
          direct = await resolveVideoSource(demoUrl);
        }
        if (cancelled) return;
        setDemoWebSource(web);
        setDemoSource(direct);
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
      setOwnedSubjects(status.fullAccess ? [] : status.ownedSubjects);
      setPayableCourse(status.payableCoursePrice ?? null);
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
      void loadBatchSubjects();
      return undefined;
    }, [refreshPayStatus, loadBatchSubjects])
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
  // the batch is sold as one course (one price); earlier single-subject
  // purchases still unlock their subject (the backend decides)
  const partlyOwned = !owned && ownedSubjects.length > 0;
  const fullPrice = payableCourse ?? course.price;
  const ctaLabel = owned
    ? "Start Learning"
    : pendingPayment
      ? "Pending Verification ⏳"
      : partlyOwned
        ? `Get Full Batch · Rs. ${fullPrice}`
        : "Pay & Enroll";

  const handleCta = () => {
    if (owned) {
      router.push(`/(routes)/course-player/${course._id}`);
      return;
    }
    if (pendingPayment) return;
    router.push(`/(routes)/pay/${course._id}`);
  };

  const linkedLive = resources?.liveClasses ?? [];
  const linkedQuizzes = resources?.quizzes ?? [];
  const hasLinked =
    linkedLive.length > 0 ||
    linkedQuizzes.length > 0 ||
    (resources?.totals?.liveClasses ?? 0) > 0 ||
    (resources?.totals?.quizzes ?? 0) > 0;

  const handleOpenLiveClass = (liveClass: CourseLinkedLiveClass) => {
    if (!liveClass.unlocked) return;
    if (liveClass.hasMeeting && liveClass.status !== "cancelled") {
      router.push({
        pathname: "/(routes)/meeting/[id]",
        params: { id: liveClass._id, title: liveClass.title },
      });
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
        {demoWebSource ? (
          <View style={styles.previewWrap}>
            <View style={styles.previewVideo}>
              <WebLessonPlayer
                source={demoWebSource}
                onError={() => setDemoWebSource(null)}
              />
            </View>
            <View style={styles.previewChip} pointerEvents="none">
              <Ionicons name="play" size={10} color="#FFFFFF" />
              <Text style={styles.previewChipText}>Demo Preview</Text>
            </View>
          </View>
        ) : demoSource ? (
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
              color={isFree ? "#059669" : Colors.primaryDark}
            />
            <Text style={[styles.chipText, isFree && styles.chipTextFree]}>
              {isFree ? "Free" : `Rs. ${course.price}`}
            </Text>
            {!isFree && Number(course.estimatedPrice) > Number(course.price) ? (
              <Text style={[styles.chipText, styles.strike, { opacity: 0.6 }]}>
                Rs. {course.estimatedPrice}
              </Text>
            ) : null}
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
                <Ionicons name="checkmark-circle" size={15} color="#059669" />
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

        {course.usesSubjects && (batchSubjects?.subjects.length ?? 0) > 0 ? (
          <View style={styles.sectionCard}>
            <Text style={styles.sectionTitle}>Subjects in this batch</Text>
            {batchSubjects!.access.expired ? (
              <Text style={styles.lockHint}>
                Your access expired on{" "}
                {new Date(batchSubjects!.access.expiresAt as string).toLocaleDateString()}. Renew to continue.
              </Text>
            ) : batchSubjects!.access.expiresAt ? (
              <Text style={styles.resourceMeta}>
                Access until {new Date(batchSubjects!.access.expiresAt).toLocaleDateString()}
              </Text>
            ) : null}
            {batchSubjects!.subjects.map((subject) => (
              <Pressable
                key={subject._id}
                style={styles.resourceRow}
                onPress={() =>
                  router.push({
                    pathname: "/(routes)/batch/[id]/[subjectId]",
                    params: { id: course._id, subjectId: subject._id },
                  })
                }
              >
                <View style={styles.resourceIcon}>
                  <Ionicons
                    name={subject.locked ? "lock-closed" : "book-outline"}
                    size={16}
                    color={subject.locked ? "#94A3B8" : Colors.primaryDark}
                  />
                </View>
                <View style={styles.resourceBody}>
                  <Text style={styles.resourceTitle}>{subject.name}</Text>
                  <Text style={styles.resourceMeta}>
                    {subject.stats?.chapters ?? 0} chapters · {subject.stats?.videos ?? 0} videos ·{" "}
                    {subject.stats?.pdfs ?? 0} notes
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={Colors.primaryDark} />
              </Pressable>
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
                    Boolean(liveClass.hasMeeting) &&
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
        {partlyOwned ? (
          <Pressable
            onPress={() => router.push(`/(routes)/course-player/${course._id}`)}
            style={styles.continueLink}
          >
            <Text style={styles.continueLinkText}>
              Continue learning your {ownedSubjects.length} subject
              {ownedSubjects.length === 1 ? "" : "s"} →
            </Text>
          </Pressable>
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
    overflow: "hidden",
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
    color: "#059669",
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
  subjectHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  subjectRowOn: {
    borderWidth: 1.5,
    borderColor: Colors.primary,
    backgroundColor: Colors.background,
  },
  strike: {
    textDecorationLine: "line-through",
  },
  subjectAction: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: Colors.primaryDark,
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
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 8,
  },
  totalLabel: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13,
    color: Colors.textMuted,
  },
  totalValue: {
    fontFamily: "Raleway_700Bold",
    fontSize: 18,
    color: Colors.textPrimary,
  },
  continueLink: {
    alignItems: "center",
    paddingBottom: 8,
  },
  continueLinkText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: "#059669",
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
