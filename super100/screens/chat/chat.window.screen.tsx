import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";

import ScreenHeader from "@components/common/screen.header";
import { Colors } from "@constants/Colors";
import { useAuth } from "@hooks/useAuth";
import {
  ChatMessage,
  fetchConversationMessages,
  sendChatMessage,
} from "@utils/api";

const PLACEHOLDER_AVATAR =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

export default function ChatWindowScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ id: string }>();
  const conversationId = Array.isArray(params.id) ? params.id[0] : params.id;
  const { user } = useAuth();
  const currentUserId = user?._id;

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [peerName, setPeerName] = useState("Mentor");
  const [peerAvatar, setPeerAvatar] = useState<string | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);

  // drop the bottom safe-area gap while the keyboard sits under the composer
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", () => setKeyboardOpen(true));
    const hide = Keyboard.addListener("keyboardDidHide", () => setKeyboardOpen(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const listRef = useRef<FlatList<ChatMessage>>(null);

  const load = useCallback(async () => {
    if (!conversationId) return;
    setError(null);
    try {
      const data = await fetchConversationMessages(conversationId);
      const senderOf = (m: ChatMessage) =>
        typeof m.sender === "string" ? m.sender : m.sender?._id;
      const peer = data.find((m) => senderOf(m) !== currentUserId);
      const peerSender = peer && typeof peer.sender !== "string" ? peer.sender : null;
      if (peerSender) {
        setPeerName(peerSender.name);
        setPeerAvatar(peerSender.avatar?.url ?? null);
      }
      setMessages(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load messages.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [conversationId, currentUserId]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load])
  );

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    void load();
  }, [load]);

  const pickImage = async () => {
    let ImagePicker: typeof import("expo-image-picker") | null = null;
    try {
      ImagePicker = require("expo-image-picker");
    } catch {
      setError("Photo picker unavailable. Update the app build, then try again.");
      return;
    }
    const picker = ImagePicker;
    if (!picker || !conversationId) return;
    try {
      const permission = await picker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError("Photo library permission is needed to send a photo.");
        return;
      }
      const result = await picker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        quality: 0.7,
        base64: true,
      });
      const asset = result.assets?.[0];
      if (!result.canceled && asset?.base64) {
        const base64: string = asset.base64;
        const dataUrl = base64.startsWith("data:")
          ? base64
          : `data:image/${asset.mimeType ?? "jpeg"};base64,${base64}`;
        await sendChatMessage({ conversationId, image: dataUrl });
        await load();
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not send the photo. Please try again."
      );
    }
  };

  const handleSendText = async () => {
    const payload = text.trim();
    if (!payload) return;
    if (!conversationId) return;
    setSending(true);
    try {
      await sendChatMessage({ conversationId, text: payload });
      setText("");
      await load();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not send the message."
      );
    } finally {
      setSending(false);
    }
  };

const mine = (message: ChatMessage) =>
  String(
    typeof message.sender === "string" ? message.sender : message.sender?._id
  ) === currentUserId;

  const renderItem = ({ item }: { item: ChatMessage }) => {
    const isMine = mine(item);
    return (
      <View
        style={[
          styles.msgWrap,
          isMine ? styles.msgWrapMine : styles.msgWrapOther,
        ]}
      >
        {!isMine ? (
          <Image
            source={{ uri: peerAvatar || PLACEHOLDER_AVATAR }}
            style={styles.msgAvatar}
          />
        ) : null}
        <View
          style={[
            styles.bubble,
            isMine ? styles.bubbleMine : styles.bubbleOther,
          ]}
        >
          {item.image?.url ? (
            <Image
              source={{ uri: item.image.url }}
              style={styles.bubbleImage}
              resizeMode="cover"
            />
          ) : null}
          {item.text ? <Text style={styles.bubbleText}>{item.text}</Text> : null}
          <Text
            style={[
              styles.bubbleTime,
              isMine ? styles.bubbleTimeMine : styles.bubbleTimeOther,
            ]}
          >
            {new Date(item.createdAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
            })}
          </Text>
        </View>
      </View>
    );
  };

  const contentBottomPadding = insets.bottom + 8;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior="padding"
      keyboardVerticalOffset={0}
    >
      <ScreenHeader
        title={peerName}
        subtitle="Conversation"
        onBack={() => router.back()}
      />

      {loading ? (
        <View style={styles.centerBox}>
          <Text style={styles.loadingText}>Loading messages...</Text>
        </View>
      ) : error && messages.length === 0 ? (
        <View style={styles.centerBox}>
          <Text style={styles.errorText}>{error}</Text>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={messages}
          keyExtractor={(item) => item._id}
          renderItem={renderItem}
          onContentSizeChange={() =>
            listRef.current?.scrollToEnd({ animated: false })
          }
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: contentBottomPadding },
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
                <Text style={styles.emoji}>👋</Text>
                <Text style={styles.emptyTitle}>No messages yet</Text>
                <Text style={styles.emptyMessage}>
                  Start the conversation below.
                </Text>
              </View>
            ) : null
          }
        />
      )}

      {/* composer */}
      <View
        style={[
          styles.composer,
          { paddingBottom: (keyboardOpen ? 0 : insets.bottom) + 10 },
        ]}
      >
        <Pressable style={styles.attachButton} hitSlop={6} onPress={pickImage}>
          <Ionicons name="image-outline" size={22} color={Colors.primaryDark} />
        </Pressable>
        <TextInput
          style={styles.input}
          value={text}
          onChangeText={setText}
          placeholder="Type a message..."
          placeholderTextColor="#9AABC2"
          multiline
        />
        <Pressable
          style={[
            styles.sendButton,
            (!text.trim() || sending) && styles.disabled,
          ]}
          onPress={() => void handleSendText()}
          disabled={!text.trim() || sending}
        >
          <Ionicons
            name="send"
            size={17}
            color="#FFFFFF"
            style={{ marginLeft: 2 }}
          />
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.softBackground,
  },
  listContent: {
    paddingHorizontal: 14,
    paddingTop: 16,
    gap: 10,
  },
  msgWrap: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  msgWrapMine: {
    justifyContent: "flex-end",
  },
  msgWrapOther: {
    justifyContent: "flex-start",
  },
  msgAvatar: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: Colors.chipBackground,
  },
  bubble: {
    maxWidth: "78%",
    borderRadius: 17,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  bubbleMine: {
    backgroundColor: Colors.primary,
    borderBottomRightRadius: 5,
  },
  bubbleOther: {
    backgroundColor: Colors.background,
    borderBottomLeftRadius: 5,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  bubbleImage: {
    width: 200,
    height: 150,
    borderRadius: 12,
    marginBottom: 5,
  },
  bubbleText: {
    fontFamily: "Nunito_400Regular",
    fontSize: 14,
    color: Colors.textPrimary,
    lineHeight: 20,
  },
  bubbleTime: {
    fontFamily: "Nunito_400Regular",
    fontSize: 10,
    marginTop: 3,
  },
  bubbleTimeMine: {
    color: "#FFFFFFCC",
    textAlign: "right",
  },
  bubbleTimeOther: {
    color: Colors.textMuted,
    textAlign: "right",
  },
  composer: {
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
    backgroundColor: Colors.background,
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  attachButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: Colors.chipBackground,
    alignItems: "center",
    justifyContent: "center",
  },
  input: {
    flex: 1,
    maxHeight: 100,
    minHeight: 40,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 13,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontFamily: "Nunito_400Regular",
    fontSize: 14,
    color: Colors.textPrimary,
    backgroundColor: Colors.softBackground,
  },
  sendButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  disabled: {
    opacity: 0.5,
  },
  centerBox: {
    flex: 1,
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
  },
});