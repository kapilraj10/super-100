import React, {
  useCallback,
  useState,
} from "react";
import {
  FlatList,
  Image,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import { Colors } from "@constants/Colors";
import { useAuth } from "@hooks/useAuth";
import {
  ChatConversation,
  ChatParticipant,
  fetchChatMentor,
  fetchConversations,
  startConversation,
} from "@utils/api";
import { subscribeToChat } from "@utils/socket";

const PLACEHOLDER_AVATAR =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

function timeAgo(dateStr?: string): string {
  if (!dateStr) return "";
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return "";
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `${days}d`;
  return date.toLocaleDateString();
}

export default function ChatListScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const currentUserId = user?._id;
  const isAdmin = user?.role === "admin";

  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [mentor, setMentor] = useState<ChatParticipant | null>(null);

  const peerOf = (conversation: ChatConversation) =>
    conversation.participants?.find((p) => String(p._id) !== currentUserId) ??
    conversation.participants?.[0];

  const load = useCallback(async () => {
    setError(null);
    try {
      const [data, mentorProfile] = await Promise.all([
        fetchConversations(),
        isAdmin ? Promise.resolve(null) : fetchChatMentor().catch(() => null),
      ]);
      setConversations(data);
      if (mentorProfile) setMentor(mentorProfile);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load chats.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAdmin]);

  // live: any new message (incoming or our own) refreshes the list order and
  // previews while this screen is open
  useFocusEffect(
    useCallback(() => {
      void load();
      return subscribeToChat(
        () => void load(),
        () => void load(),
      );
    }, [load])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void load();
  }, [load]);

  const chatWithMentor = async () => {
    if (opening) return;
    setOpening(true);
    setError(null);
    try {
      const conversation = await startConversation({ mentor: true });
      await load();
      router.push(`/(routes)/chat/${conversation._id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not open chat.");
    } finally {
      setOpening(false);
    }
  };

  const openConversation = (conversation: ChatConversation) => {
    router.push(`/(routes)/chat/${conversation._id}`);
  };

  const renderItem = ({ item }: { item: ChatConversation }) => {
    const peer = peerOf(item);
    const last = item.lastMessage;
    return (
      <Pressable
        style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
        onPress={() => openConversation(item)}
      >
        <Image
          source={{
            uri: peer?.avatar?.url || PLACEHOLDER_AVATAR,
          }}
          style={styles.avatar}
        />
        <View style={styles.cardBody}>
          <View style={styles.cardTop}>
            <Text style={styles.peerName} numberOfLines={1}>
              {peer?.name ?? "Mentor"}
            </Text>
            <Text style={styles.time}>
              {timeAgo(last?.createdAt || item.updatedAt)}
            </Text>
          </View>
          <View style={styles.cardBottom}>
            <Text style={styles.lastMessage} numberOfLines={1}>
              {last ? (last.image ? "📷 Photo" : last.text) : "Say hello 👋"}
            </Text>
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={15}
              color={Colors.textMuted}
            />
          </View>
        </View>
      </Pressable>
    );
  };

  return (
    <View style={styles.screen}>
      {/* inline header (tab screen — no back button) */}
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text style={styles.headerTitle}>Messages</Text>
        <Text style={styles.headerSubtitle}>
          {isAdmin ? "All conversations" : "Chat with your mentor"}
        </Text>
      </View>

      {!isAdmin ? (
        <Pressable
          style={({ pressed }) => [
            styles.mentorButton,
            pressed && styles.cardPressed,
            opening && styles.disabled,
          ]}
          onPress={() => void chatWithMentor()}
          disabled={opening}
        >
          {mentor?.avatar?.url ? (
            <Image source={{ uri: mentor.avatar.url }} style={styles.mentorAvatar} />
          ) : (
            <View style={styles.mentorIconWrap}>
              <Ionicons name="school" size={19} color="#FFFFFF" />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.mentorTitle} numberOfLines={1}>
              {mentor?.name ? `${mentor.name} · Mentor` : "Chat with Mentor"}
            </Text>
            <Text style={styles.mentorSubtitle}>
              {opening
                ? "Opening..."
                : "Ask doubts privately — only you and your mentor see this chat"}
            </Text>
          </View>
          <Ionicons
            name="arrow-forward-circle"
            size={24}
            color={Colors.primaryDeep}
          />
        </Pressable>
      ) : null}

      {error && conversations.length === 0 ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.centerBox}>
          <Text style={styles.loadingText}>Loading chats...</Text>
        </View>
      ) : (
        <FlatList
          data={conversations}
          keyExtractor={(item) => item._id}
          renderItem={renderItem}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: insets.bottom + 100 },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={Colors.primary}
            />
          }
          ListEmptyComponent={
            !loading && !error ? (
              <View style={styles.centerBox}>
                <Text style={styles.emoji}>💬</Text>
                <Text style={styles.emptyTitle}>No conversations yet</Text>
                <Text style={styles.emptyMessage}>
                  {isAdmin
                    ? "When students message you, their chats appear here."
                    : "Tap “Chat with Mentor” above to start messaging."}
                </Text>
              </View>
            ) : undefined
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  header: {
    backgroundColor: Colors.background,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  headerTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 22,
    color: Colors.textPrimary,
  },
  headerSubtitle: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
  },
  mentorButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginHorizontal: 16,
    marginTop: 14,
    marginBottom: 4,
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  mentorIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  mentorAvatar: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: Colors.chipBackground,
  },
  mentorTitle: {
    fontFamily: "Nunito_700Bold",
    fontSize: 14.5,
    color: Colors.textPrimary,
  },
  mentorSubtitle: {
    fontFamily: "Nunito_400Regular",
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 1,
  },
  disabled: {
    opacity: 0.6,
  },
  listContent: {
    padding: 16,
    gap: 10,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: Colors.background,
    borderRadius: 16,
    padding: 13,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  cardPressed: {
    opacity: 0.85,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 15,
    backgroundColor: Colors.chipBackground,
  },
  cardBody: {
    flex: 1,
    gap: 4,
  },
  cardTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  peerName: {
    flex: 1,
    fontFamily: "Nunito_700Bold",
    fontSize: 14.5,
    color: Colors.textPrimary,
  },
  time: {
    fontFamily: "Nunito_400Regular",
    fontSize: 11,
    color: Colors.textMuted,
  },
  cardBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
  },
  lastMessage: {
    flex: 1,
    fontFamily: "Nunito_400Regular",
    fontSize: 12.5,
    color: Colors.textMuted,
  },
  centerBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 60,
    paddingHorizontal: 32,
    gap: 8,
  },
  errorText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13,
    color: "#D93025",
    textAlign: "center",
  },
  loadingText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13,
    color: Colors.textMuted,
  },
  emoji: {
    fontSize: 40,
  },
  emptyTitle: {
    fontFamily: "Raleway_700Bold",
    fontSize: 17,
    color: Colors.textPrimary,
  },
  emptyMessage: {
    fontFamily: "Nunito_400Regular",
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: "center",
    lineHeight: 20,
  },
});