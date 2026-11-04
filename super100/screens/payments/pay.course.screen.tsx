import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import PrimaryButton from "@components/onboarding/PrimaryButton";
import { Colors } from "@constants/Colors";
import React, { useCallback, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import {
  CoursePaymentStatus,
  fetchCoursePaymentStatus,
  fetchPaymentMethods,
  fetchPlanPaymentStatus,
  PaymentMethodInfo,
  submitPayment,
} from "@utils/api";

type Props = { courseId?: string; planId?: string; subjects?: string[] };

export default function PayCourseScreen({ courseId, planId, subjects }: Props) {
  // display label for the chosen subjects ("Biology, Physics")
  const subject = subjects?.length ? subjects.join(", ") : undefined;
  const subjectsKey = subjects?.join("\u0000") ?? "";
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [methods, setMethods] = useState<PaymentMethodInfo[]>([]);
  const [selectedMethod, setSelectedMethod] =
    useState<PaymentMethodInfo | null>(null);
  const [paymentStatus, setPaymentStatus] =
    useState<CoursePaymentStatus>("AVAILABLE");
  const [rejectionReason, setRejectionReason] = useState<string | null>(null);
  const [transactionCode, setTransactionCode] = useState("");
  const [paidAmount, setPaidAmount] = useState("");
  const [proofBase64, setProofBase64] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  // amount due (subject price, or full course minus subjects already owned)
  const [amountDue, setAmountDue] = useState<number | null>(null);
  const [fullPrice, setFullPrice] = useState<number | null>(null);

  const isPlan = Boolean(planId);
  const targetId = planId ?? courseId;
  const title = isPlan
    ? "Go Premium"
    : subject
      ? subjects && subjects.length > 1
        ? `Pay for ${subjects.length} subjects`
        : `Pay for ${subject}`
      : "Pay for Course";

  const load = useCallback(async () => {
    if (!targetId) return;
    setError(null);
    setLoading(true);
    try {
      const [paymentMethods, status] = await Promise.all([
        fetchPaymentMethods(),
        isPlan
          ? fetchPlanPaymentStatus(planId as string)
          : fetchCoursePaymentStatus(courseId as string, subjects),
      ]);
      setMethods(paymentMethods);
      if (paymentMethods.length > 0) setSelectedMethod(paymentMethods[0]);
      setPaymentStatus(status.status);
      setRejectionReason(status.rejectionReason ?? null);
      if (typeof status.price === "number") {
        setAmountDue(status.price);
        setPaidAmount((prev) => prev || String(status.price));
      }
      setFullPrice(
        "fullPrice" in status && typeof status.fullPrice === "number"
          ? status.fullPrice
          : null,
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load payment info.",
      );
    } finally {
      setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [targetId, isPlan, subjectsKey]);

  // re-check status whenever the screen gains focus so a freshly-approved
  // payment flips the user to the "already subscribed" state automatically
  useFocusEffect(
    useCallback(() => {
      void load();
      return undefined;
    }, [load])
  );

  const pickProof = async () => {
    // lazy-require so a missing native module (app built before the
    // dependency was added) degrades to a message instead of crashing
    let ImagePicker: typeof import("expo-image-picker") | null = null;
    try {
      ImagePicker = require("expo-image-picker");
    } catch {
      setError(
        "Photo picker unavailable. Update the app build, then try again."
      );
      return;
    }
    const picker = ImagePicker;
    if (!picker) return;
    try {
      const result = await picker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.7,
        base64: true,
      });
      const asset = result.assets?.[0];
      if (!result.canceled && asset?.base64) {
        const base64: string = asset.base64;
        // some Android pickers return base64 that already includes the
        // data-url prefix — don't stack a second one on top of it
        const dataUrl = base64.startsWith("data:")
          ? base64
          : `data:image/${asset.mimeType ?? "jpeg"};base64,${base64}`;
        setProofBase64(dataUrl);
      }
    } catch {
      setError(
        "Photo picker unavailable in this app build. Please update/rebuild the app or submit your proof on the website."
      );
    }
  };

  const handleSubmit = async () => {
    if (!selectedMethod) return;
    const code = transactionCode.trim();
    const amount = Number(paidAmount.trim());
    if (code.length < 4) {
      setError("Enter the full transaction / reference code.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter the amount you paid.");
      return;
    }
    if (!proofBase64) {
      setError("Attach a screenshot of your payment proof.");
      return;
    }
    setError(null);
    setSubmitting(true);
    try {
      await submitPayment({
        ...(isPlan ? { planId } : { courseId, subjects }),
        methodId: selectedMethod._id,
        amount,
        transactionCode: code,
        proofBase64,
      });
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not submit payment.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title={title} onBack={() => router.back()} />
        <LoadingView label="Loading payment options..." />
      </View>
    );
  }

  // already owns the plan / course — no payment is happening, so don't show
  // the "pending verification" screen (that confused users into thinking the
  // app was stuck). Offer a clear back path instead.
  if (paymentStatus === "OWNED") {
    return (
      <View style={styles.screen}>
        <ScreenHeader title={title} onBack={() => router.back()} />
        <EmptyState
          emoji="✅"
          title={isPlan ? "Already subscribed" : "You own this"}
          message={
            isPlan
              ? "An active subscription for this plan was found."
              : subject
                ? "You already have access to the selected subjects."
                : "You already have access to this course."
          }
        />
        <PrimaryButton
          label="Go back"
          onPress={() => router.back()}
        />
      </View>
    );
  }

  if (paymentStatus === "PENDING" && !submitted) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title={title} onBack={() => router.back()} />
        <EmptyState
          emoji="⏳"
          title="Payment pending verification"
          message={
            isPlan
              ? "You already submitted a payment for this plan. An admin is reviewing it — you'll be unlocked as soon as it's approved."
              : `You already submitted a payment for this ${subject ? "subject (or its course)" : "course"}. An admin is reviewing it — you'll be unlocked as soon as it's approved.`
          }
        />
        <PrimaryButton
          label="View payment history"
          onPress={() => router.push("/(routes)/payments")}
        />
      </View>
    );
  }

  if (submitted) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title={title} onBack={() => router.back()} />
        <EmptyState
          emoji="⏳"
          title="Payment submitted"
          message={
            isPlan
              ? "Your subscription payment was submitted. It activates as soon as an admin verifies it."
              : `Your payment was submitted. ${subject ? "Subject" : "Course"} access unlocks once an admin verifies it.`
          }
        />
        <PrimaryButton
          label="View payment history"
          onPress={() => router.push("/(routes)/payments")}
        />
      </View>
    );
  }

  if (error && methods.length === 0) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title={title} onBack={() => router.back()} />
        <ErrorState message={error} onRetry={() => void load()} />
      </View>
    );
  }

  if (methods.length === 0) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title={title} onBack={() => router.back()} />
        <EmptyState
          emoji="💳"
          title="No payment methods"
          message="No payment methods are available right now. Please check back soon."
        />
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1 }}
      behavior="padding"
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={{
          padding: 16,
          paddingBottom: insets.bottom + 32,
          gap: 14,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <ScreenHeader
          title={title}
          subtitle={isPlan ? "Quiz subscription payment" : "QR payment"}
          onBack={() => router.back()}
        />

        {!isPlan && amountDue !== null ? (
          <View style={styles.card}>
            <Text style={styles.metaLabel}>Amount to pay</Text>
            <Text style={styles.amountDue}>Rs. {amountDue}</Text>
            <Text style={styles.instructions}>
              {subject
                ? subject
                : fullPrice !== null && fullPrice > amountDue
                  ? `Full course (Rs. ${fullPrice}) minus subjects you already own`
                  : "Full course — every subject"}
            </Text>
          </View>
        ) : null}

        {/* step 1 — method */}
        <Text style={styles.stepLabel}>1. Choose a payment method</Text>
        <View style={styles.methodRow}>
          {methods.map((m) => {
            const active = selectedMethod?._id === m._id;
            return (
              <Pressable
                key={m._id}
                onPress={() => setSelectedMethod(m)}
                style={[
                  styles.methodChip,
                  active ? styles.methodChipActive : null,
                ]}
              >
                <Text
                  style={[
                    styles.methodText,
                    active ? styles.methodTextActive : null,
                  ]}
                >
                  {m.name}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* step 2 — QR */}
        {selectedMethod ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              2. Scan this QR ({selectedMethod.name})
            </Text>
            <View style={styles.qrRow}>
              {selectedMethod.qrImage?.url ? (
                <Image
                  source={{ uri: selectedMethod.qrImage.url }}
                  style={styles.qrImage}
                  resizeMode="contain"
                />
              ) : (
                <View style={[styles.qrImage, styles.qrPlaceholder]}>
                  <Text style={styles.qrPlaceholderText}>No QR</Text>
                </View>
              )}
              <View style={{ flex: 1, gap: 4 }}>
                {selectedMethod.accountName ? (
                  <>
                    <Text style={styles.metaLabel}>Account name</Text>
                    <Text style={styles.metaValue}>
                      {selectedMethod.accountName}
                    </Text>
                  </>
                ) : null}
                {selectedMethod.accountNumber ? (
                  <>
                    <Text style={styles.metaLabel}>Account number</Text>
                    <Text style={styles.metaValue}>
                      {selectedMethod.accountNumber}
                    </Text>
                  </>
                ) : null}
              </View>
            </View>
            {selectedMethod.instructions ? (
              <Text style={styles.instructions}>
                {selectedMethod.instructions}
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* rejected banner — let the user re-submit with a fresh proof */}
        {paymentStatus === "REJECTED" ? (
          <View style={styles.rejectedBox}>
            <Text style={styles.rejectedTitle}>
              Your last payment was rejected
            </Text>
            {rejectionReason ? (
              <Text style={styles.rejectedReason}>
                Reason: {rejectionReason}
              </Text>
            ) : null}
            <Text style={styles.rejectedHint}>
              You can submit a new transaction below.
            </Text>
          </View>
        ) : null}

        {/* step 3 — details */}
        <View style={styles.card}>
          <Text style={styles.cardTitle}>3. Submit your payment details</Text>

          <Text style={styles.fieldLabel}>Transaction / reference code</Text>
          <TextInput
            value={transactionCode}
            onChangeText={setTransactionCode}
            placeholder="e.g. 9F3K2L8Q"
            placeholderTextColor="#94A3B8"
            autoCapitalize="characters"
            style={styles.input}
          />

          <Text style={styles.fieldLabel}>Paid amount (NPR)</Text>
          <TextInput
            value={paidAmount}
            onChangeText={(text) =>
              setPaidAmount(text.replace(/[^0-9.]/g, ""))
            }
            placeholder="e.g. 1500"
            placeholderTextColor="#94A3B8"
            keyboardType="decimal-pad"
            style={styles.input}
          />

          <Text style={styles.fieldLabel}>Payment proof (screenshot)</Text>
          <Pressable
            onPress={() => void pickProof()}
            style={({ pressed }) => [
              styles.proofButton,
              proofBase64 ? styles.proofButtonReady : null,
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[
                styles.proofText,
                proofBase64 ? styles.proofTextReady : null,
              ]}
            >
              {proofBase64 ? "✓ Screenshot attached — tap to change" : "Choose from gallery"}
            </Text>
          </Pressable>

          {error ? <Text style={styles.errorText}>{error}</Text> : null}

          <PrimaryButton
            label={submitting ? "Submitting..." : "Submit Payment"}
            onPress={() => void handleSubmit()}
            disabled={submitting}
            loading={submitting}
          />
          <Text style={styles.hint}>
            {isPlan
              ? "Your subscription activates after admin verification."
              : "Course access activates after admin verification."}
          </Text>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  amountDue: {
    fontFamily: "Raleway_700Bold",
    fontSize: 22,
    color: Colors.textPrimary,
  },
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  center: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  stepLabel: {
    fontFamily: "Raleway_700Bold",
    fontSize: 15,
    color: Colors.textPrimary,
  },
  methodRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  methodChip: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 9,
    backgroundColor: Colors.background,
  },
  methodChipActive: {
    borderColor: Colors.primary,
    backgroundColor: "#EEF8FE",
  },
  methodText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  methodTextActive: {
    color: Colors.primaryDark,
  },
  card: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 16,
    gap: 10,
  },
  cardTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 14.5,
    color: Colors.textPrimary,
  },
  qrRow: {
    flexDirection: "row",
    gap: 14,
    alignItems: "center",
  },
  qrImage: {
    width: 150,
    height: 150,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: "#FFFFFF",
  },
  qrPlaceholder: {
    alignItems: "center",
    justifyContent: "center",
  },
  qrPlaceholderText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13,
    color: Colors.textMuted,
  },
  metaLabel: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  metaValue: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13.5,
    color: Colors.textPrimary,
  },
  instructions: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    lineHeight: 18,
    color: Colors.textMuted,
  },
  fieldLabel: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12.5,
    color: Colors.textMuted,
    marginTop: 2,
  },
  input: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 12,
    backgroundColor: Colors.background,
    paddingHorizontal: 14,
    paddingVertical: Platform.select({ ios: 12, android: 9 }),
    fontFamily: "Nunito_400Regular",
    fontSize: 14,
    color: Colors.textPrimary,
  },
  proofButton: {
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: Colors.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
  },
  proofButtonReady: {
    borderStyle: "solid",
    backgroundColor: "#ECFDF5",
    borderColor: "#10B981",
  },
  pressed: {
    opacity: 0.85,
  },
  proofText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 13,
    color: Colors.primaryDark,
  },
  proofTextReady: {
    color: "#059669",
  },
  errorText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12.5,
    color: "#DC2626",
  },
  hint: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    textAlign: "center",
    color: Colors.textMuted,
  },
  rejectedBox: {
    backgroundColor: "#FEF2F2",
    borderRadius: 14,
    padding: 14,
    gap: 4,
    borderWidth: 1,
    borderColor: "#FECACA",
  },
  rejectedTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 14,
    color: "#B91C1C",
  },
  rejectedReason: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    lineHeight: 18,
    color: "#B91C1C",
  },
  rejectedHint: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12,
    color: "#7F1D1D",
    marginTop: 2,
  },
});