import { io, Socket } from "socket.io-client";

import type { ChatMessage } from "@utils/api";
import { getAccessToken } from "@utils/storage";

const API_URL =
  (process.env.EXPO_PUBLIC_API_URL as string | undefined) ??
  "https://api.super100.online/api/v1";
// socket.io lives on the server root, not under /api/v1
const SOCKET_URL = API_URL.replace(/\/api\/v\d+\/?$/, "");

let socket: Socket | null = null;

// one shared connection while signed in. the token is read on every
// (re)connect, so a refreshed access token is picked up automatically.
export function getSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_URL, {
      transports: ["websocket"],
      auth: (cb) => {
        void getAccessToken().then((token) => cb({ token }));
      },
    });
  }
  return socket;
}

export function disconnectSocket(): void {
  socket?.disconnect();
  socket = null;
}

// calls onMessage for every chat message sent to or by this user. onReconnect
// fires after the connection drops and comes back, so screens can refetch
// anything they missed. returns an unsubscribe function.
export function subscribeToChat(
  onMessage: (message: ChatMessage) => void,
  onReconnect?: () => void,
): () => void {
  const s = getSocket();
  let connectedOnce = s.connected;
  const handleConnect = () => {
    if (connectedOnce) onReconnect?.();
    connectedOnce = true;
  };
  s.on("chatMessage", onMessage);
  s.on("connect", handleConnect);
  return () => {
    s.off("chatMessage", onMessage);
    s.off("connect", handleConnect);
  };
}

// the conversation currently on screen — its messages don't need a banner
let activeConversationId: string | null = null;

export const setActiveConversation = (id: string | null) => {
  activeConversationId = id;
};

export const getActiveConversation = () => activeConversationId;

// an admin deleted a whole conversation or a single message. returns an
// unsubscribe function.
export function subscribeToChatDeletes(handlers: {
  onConversationDeleted?: (conversationId: string) => void;
  onMessageDeleted?: (conversationId: string, messageId: string) => void;
}): () => void {
  const s = getSocket();
  const handleConversation = (payload: { conversationId?: string }) => {
    if (payload?.conversationId) handlers.onConversationDeleted?.(String(payload.conversationId));
  };
  const handleMessage = (payload: { conversationId?: string; messageId?: string }) => {
    if (payload?.conversationId && payload?.messageId) {
      handlers.onMessageDeleted?.(String(payload.conversationId), String(payload.messageId));
    }
  };
  s.on("chatDeleted", handleConversation);
  s.on("chatMessageDeleted", handleMessage);
  return () => {
    s.off("chatDeleted", handleConversation);
    s.off("chatMessageDeleted", handleMessage);
  };
}
