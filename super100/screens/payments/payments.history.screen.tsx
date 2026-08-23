import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import { Colors } from "@constants/Colors";
import React, { useCallback, useEffect, useState } from "react";
import {
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";

import {
  fetchMyPayments,
  PaymentRecord,
  PaymentRecordStatus,
} from "@utils/api";

const STATUS_STYLES: Record<
  PaymentRecordStatus,
  { bg: string; text: string }
> = {
  PENDING: { bg: "#FEF3C7", text: "#B45309" },
  APPROVED: { bg: "#D1FAE5", text: "#047857" },
  REJECTED: { bg: "#FEE2E2", text: "#B91C1C" },
};

function formatWhen(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function PaymentsHistoryScreen() {
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [openProof, setOpenProof] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setPayments(await fetchMyPayments());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load payments.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <LoadingView label="Loading your payments..." />;

  if (error && payments.length === 0) {
    return <ErrorState message={error} onRetry={() => void load()} />;
  }

  return (
    <View style={styles.screen}>
      <ScreenHeader title="My Payments" subtitle="Your purchase history" />

      <FlatList
        data={payments}
        keyExtractor={(item) => item._id}
        contentContainerStyle={{ padding: 16, gap: 12 }}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={async () => {
              setRefreshing(true);
              await load();
              setRefreshing(false);
            }}
            tintColor={Colors.primary}
            colors={[Colors.primary]}
          />
        }
        ListEmptyComponent={
          <EmptyState
            emoji="🧾"
            title="No payments yet"
            message="Purchase a course and it will show up here."
          />
        }
        renderItem={({ item }) => {
          const badge = STATUS_STYLES[item.status];
          return (
            <View style={styles.card}>
              <View style={styles.cardTopRow}>
                <Text style={[styles.courseName]} numberOfLines={2}>
                  {item.courseName ?? "Course"}
                </Text>
                <View
                  style={[
                    styles.badge,
                    { backgroundColor: badge.bg },
                  ]}
                >
                  <Text style={[styles.badgeText, { color: badge.text }]}>
                    {item.status}
                  </Text>
                </View>
              </View>
              <Text style={styles.meta}>
                {item.methodName ?? "Payment"} · Rs{" "}
                {item.amount.toLocaleString()} · {item.transactionCode}
              </Text>
              <Text style={styles.metaMuted}>{formatWhen(item.createdAt)}</Text>

              {item.status === "REJECTED" && item.rejectionReason ? (
                <View style={styles.reasonBox}>
                  <Text style={styles.reasonText}>
                    Reason: {item.rejectionReason}
                  </Text>
                </View>
              ) : null}

              {item.proof?.url ? (
                <Pressable
                  onPress={() =>
                    setOpenProof(
                      openProof === item._id ? null : item._id
                    )
                  }
                >
                  <Text style={styles.proofToggle}>
                    {openProof === item._id ? "Hide proof" : "View proof"}
                  </Text>
                </Pressable>
              ) : null}
              {openProof === item._id && item.proof?.url ? (
                <Image
                  source={{ uri: item.proof.url }}
                  style={styles.proofImage}
                  resizeMode="contain"
                />
              ) : null}
            </View>
          );
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  card: {
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 15,
    gap: 6,
  },
  cardTopRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: 8,
  },
  courseName: {
    flex: 1,
    fontFamily: "Raleway_700Bold",
    fontSize: 15,
    lineHeight: 20,
    color: Colors.textPrimary,
  },
  badge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
  },
  badgeText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 10,
    letterSpacing: 0.4,
  },
  meta: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12.5,
    color: Colors.textPrimary,
  },
  metaMuted: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    color: Colors.textMuted,
  },
  reasonBox: {
    backgroundColor: "#FEF2F2",
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  reasonText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: "#B91C1C",
  },
  proofToggle: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 12.5,
    color: Colors.primaryDark,
    marginTop: 2,
  },
  proofImage: {
    width: "100%",
    height: 220,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: Colors.border,
    marginTop: 4,
  },
});
