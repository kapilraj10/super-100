import { EmptyState, ErrorState, LoadingView } from "@components/common/states";
import ScreenHeader from "@components/common/screen.header";
import { Colors } from "@constants/Colors";
import React, { useCallback, useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

import {
  fetchPlans,
  fetchSubscription,
  Plan,
  SubscriptionStatus,
} from "@utils/api";

export default function SubscriptionScreen() {
  const router = useRouter();

  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscription, setSubscription] = useState<SubscriptionStatus | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [planData, subData] = await Promise.all([
        fetchPlans(),
        fetchSubscription(),
      ]);
      setPlans(planData);
      setSubscription(subData);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not load plans.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  // reload whenever the screen gains focus so a freshly-approved
  // QR payment reflects immediately when the user comes back
  useFocusEffect(
    useCallback(() => {
      void load();
      return undefined;
    }, [load])
  );

  if (loading) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Subscription" onBack={() => router.back()} />
        <LoadingView label="Loading plans..." />
      </View>
    );
  }

  if (error && plans.length === 0) {
    return (
      <View style={styles.screen}>
        <ScreenHeader title="Subscription" onBack={() => router.back()} />
        <ErrorState message={error} onRetry={() => void load()} />
      </View>
    );
  }

  const formatDate = (value: string | null) =>
    value ? new Date(value).toDateString() : "";

  return (
    <View style={styles.screen}>
      <ScreenHeader
        title="Go Premium"
        subtitle="Unlock every quiz & mock test"
        onBack={() => router.back()}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* status card */}
        <View
          style={[
            styles.statusCard,
            subscription?.hasActive ? styles.statusActive : null,
          ]}
        >
          <Ionicons
            name={subscription?.hasActive ? "shield-checkmark" : "shield-outline"}
            size={26}
            color={subscription?.hasActive ? "#1D7A46" : Colors.textMuted}
          />
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.statusTitle,
                subscription?.hasActive && styles.statusTitleActive,
              ]}
            >
              {subscription?.hasActive
                ? `${subscription.planName} — Active`
                : "Free Plan"}
            </Text>
            <Text style={styles.statusMeta}>
              {subscription?.hasActive && subscription.endDate
                ? `Renews/expires on ${formatDate(subscription.endDate)}`
                : "You can only access free quizzes right now."}
            </Text>
          </View>
        </View>

        {/* plans */}
        {plans.length === 0 ? (
          <EmptyState
            emoji="💳"
            title="No plans available"
            message="Subscription plans will appear here once published."
          />
        ) : (
          <>
            {plans.map((plan) => {
              const isCurrent =
                subscription?.hasActive &&
                subscription.planName === plan.name;
              const longestDays = Math.max(
                0,
                ...plans.map((p) => p.durationDays)
              );
              const highlight =
                !subscription?.hasActive &&
                plan.durationDays === longestDays;
              return (
                <View
                  key={plan._id}
                  style={[styles.planCard, highlight && styles.planHighlight]}
                >
                  {highlight ? (
                    <View style={styles.bestValueChip}>
                      <Text style={styles.bestValueText}>BEST VALUE</Text>
                    </View>
                  ) : null}

                  <View style={styles.planHead}>
                    <Text style={styles.planName}>{plan.name}</Text>
                    <View style={styles.priceRow}>
                      <Text style={styles.price}>₹{plan.price.toLocaleString()}</Text>
                      <Text style={styles.duration}>
                        / {plan.durationDays} days
                      </Text>
                    </View>
                  </View>

                  {plan.description ? (
                    <Text style={styles.planDescription}>{plan.description}</Text>
                  ) : null}

                  {plan.features.length > 0 ? (
                    <View style={styles.featureList}>
                      {plan.features.map((feature, i) => (
                        <View key={i} style={styles.featureRow}>
                          <Ionicons
                            name="checkmark-circle"
                            size={15}
                            color="#1D7A46"
                          />
                          <Text style={styles.featureText}>{feature}</Text>
                        </View>
                      ))}
                    </View>
                  ) : null}

                  <Pressable
                    onPress={() =>
                      router.push({
                        pathname: "/(routes)/pay/[id]",
                        params: { id: plan._id, type: "plan" },
                      })
                    }
                    disabled={Boolean(isCurrent)}
                    style={[
                      styles.payButton,
                      isCurrent && styles.payButtonDisabled,
                    ]}
                  >
                    <Text style={styles.payLabel}>
                      {isCurrent
                        ? "Current Plan ✓"
                        : `Pay via QR · ₹${plan.price}`}
                    </Text>
                  </Pressable>
                </View>
              );
            })}

            <Text style={styles.disclaimer}>
              Scan the QR with your banking app, submit your transaction code
              and a screenshot of the payment — your subscription activates as
              soon as an admin verifies it.
            </Text>
          </>
        )}

        <View style={{ height: 20 }} />
      </ScrollView>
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
    gap: 14,
  },
  statusCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  statusActive: {
    backgroundColor: "#F2FBF5",
    borderColor: "#CDEBD8",
  },
  statusTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 15.5,
    color: Colors.textPrimary,
  },
  statusTitleActive: {
    color: "#1D7A46",
  },
  statusMeta: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    color: Colors.textMuted,
    marginTop: 2,
  },
  planCard: {
    backgroundColor: Colors.background,
    borderRadius: 18,
    padding: 16,
    gap: 12,
    shadowColor: Colors.primaryDeep,
    shadowOpacity: 0.05,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  planHighlight: {
    borderColor: Colors.primary,
    borderWidth: 2,
  },
  bestValueChip: {
    alignSelf: "flex-start",
    backgroundColor: "#FEF3C7",
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  bestValueText: {
    fontFamily: "Nunito_700Bold",
    fontSize: 10,
    color: "#B45309",
    letterSpacing: 0.5,
  },
  planHead: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  planName: {
    fontFamily: "Raleway_700Bold",
    fontSize: 17.5,
    color: Colors.textPrimary,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 3,
  },
  price: {
    fontFamily: "Raleway_700Bold",
    fontSize: 21,
    color: Colors.primaryDark,
  },
  duration: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: Colors.textMuted,
  },
  planDescription: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13,
    lineHeight: 19,
    color: Colors.textMuted,
  },
  featureList: {
    gap: 7,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  featureText: {
    fontFamily: "Nunito_600SemiBold",
    fontSize: 13,
    color: Colors.textPrimary,
  },
  payButton: {
    height: 48,
    borderRadius: 14,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  payButtonDisabled: {
    opacity: 0.55,
  },
  payLabel: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14.5,
    color: "#FFFFFF",
  },
  disclaimer: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11.5,
    lineHeight: 17,
    color: Colors.textMuted,
    textAlign: "center",
    paddingHorizontal: 8,
  },
});
