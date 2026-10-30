"use client";
import React, { FC, useEffect, useMemo, useRef, useState } from "react";
import SafeImage from "../../utils/SafeImage";
import { toast } from "react-hot-toast";
import socketIO from "socket.io-client";
import { format } from "timeago.js";
import { FcPlanner } from "react-icons/fc";
import {
  FiSend,
  FiImage,
  FiX,
  FiMessageSquare,
  FiLoader,
} from "react-icons/fi";
import {
  useGetChatMentorQuery,
  useGetConversationsQuery,
  useGetOrCreateConversationMutation,
  useGetConversationMessagesQuery,
  useSendMessageMutation,
} from "@/redux/features/chat/chatApi";

const ENDPOINT = process.env.NEXT_PUBLIC_SOCKET_SERVER_URI || "";

type Props = {
  user: any;
};

const Messages: FC<Props> = ({ user }) => {
  const currentUserId = String(user?._id);
  const isAdmin = user?.role === "admin";

  const [activeConversation, setActiveConversation] = useState<any>(null);
  const [text, setText] = useState("");
  const [previewImage, setPreviewImage] = useState<string | null>(null);

  const {
    data: conversationData,
    isLoading: conversationsLoading,
    refetch: refetchConversations,
  } = useGetConversationsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });

  const [
    getOrCreateConversation,
    { isLoading: creatingConversation },
  ] = useGetOrCreateConversationMutation();

  const [sendMessage, { isLoading: sending }] = useSendMessageMutation();
  const { data: mentorData } = useGetChatMentorQuery(undefined, { skip: isAdmin });
  const mentor = mentorData?.mentor;

  const {
    data: messagesData,
    refetch: refetchMessages,
  } = useGetConversationMessagesQuery(activeConversation?._id, {
    skip: !activeConversation?._id,
  });

  const conversations = useMemo(() => conversationData?.conversations ?? [], [
    conversationData,
  ]);

  const activeId = activeConversation?._id;

  const peer = (conversation: any) => {
    const participants = conversation?.participants ?? [];
    return (
      participants.find(
        (p: any) => String(p._id || p) !== currentUserId
      ) || participants[0]
    );
  };

  const peerName = (conversation: any) =>
    peer(conversation)?.name || "Unknown";
  const peerAvatar = (conversation: any) => peer(conversation)?.avatar;

  // realtime socket updates
  useEffect(() => {
    if (!ENDPOINT || !currentUserId) return;
    const socket = socketIO(ENDPOINT, {
      transports: ["websocket"],
      // the server authenticates the socket from the login cookie
      withCredentials: true,
      reconnectionAttempts: 3,
      timeout: 5000,
    });

    socket.emit("joinChatRoom", currentUserId);

    const handler = (incoming: any) => {
      refetchConversations();
      if (activeId && incoming?.conversationId === activeId) {
        refetchMessages();
      }
    };

    socket.on("chatMessage", handler);

    return () => {
      socket.off("chatMessage", handler);
      socket.emit("leaveChatRoom", currentUserId);
      socket.disconnect();
    };
  }, [currentUserId, refetchConversations, activeId, refetchMessages]);

  // auto select first conversation
  useEffect(() => {
    if (!activeConversation && conversations.length > 0) {
      setActiveConversation(conversations[0]);
    }
  }, [conversations, activeConversation]);

  const openConversation = (conversation: any) => {
    setActiveConversation(conversation);
  };

  const chatWithMentor = async () => {
    try {
      const result: any = await getOrCreateConversation({ mentor: true });
      if (result?.data?.conversation) {
        setActiveConversation(result.data.conversation);
        refetchConversations();
      } else {
        toast.error(result?.error?.data?.message || "Couldn't open the chat. Please try again.");
      }
    } catch (error: any) {
      toast.error(error?.data?.message || "Couldn't open the chat. Please try again.");
    }
  };

  const handleImagePick = (e: any) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setPreviewImage(reader.result as string);
    reader.readAsDataURL(file);
    e.target.value = "";
  };

  const handleSend = async () => {
    const payload = text.trim();
    if (!payload && !previewImage) return;
    if (!activeId) return;

    const body: any = {
      conversationId: activeId,
      text: payload || "",
    };
    if (previewImage) {
      body.image = previewImage;
    }

    try {
      await sendMessage(body).unwrap();
      setText("");
      setPreviewImage(null);
      refetchConversations();
    } catch (error: any) {
      toast.error(error?.data?.message || "Couldn't send your message. Please try again.");
    }
  };

  return (
    <div className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 shadow-soft-sm dark:shadow-none overflow-hidden h-[560px] flex flex-col">
      {/* empty: no user */}
      {!currentUserId ? (
        <div className="flex-1 flex items-center justify-center text-sm text-surface-400 font-Poppins">
          Loading messages…
        </div>
      ) : (
        <div className="flex flex-1 min-h-0">
          {/* Conversations list */}
          <div className="w-[240px] md:w-[280px] border-r border-surface-100 dark:border-surface-800 flex flex-col min-h-0">
            <div className="p-4 border-b border-surface-100 dark:border-surface-800">
              <div className="flex items-center gap-2 text-navy dark:text-white font-Poppins font-semibold text-sm">
                <FiMessageSquare size={16} />
                Messages
              </div>
              {!isAdmin && (
                <>
                <button
                  onClick={chatWithMentor}
                  disabled={creatingConversation}
                  className="mt-3 w-full flex items-center gap-3 p-2.5 text-left rounded-xl border border-surface-200 dark:border-surface-700 hover:border-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/30 transition-all active:scale-[0.98] disabled:opacity-60"
                >
                  <SafeImage
                    src={mentor?.avatar}
                    alt=""
                    width={40}
                    height={40}
                    className="w-10 h-10 rounded-full object-cover shrink-0"
                  />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold font-Poppins text-navy dark:text-white truncate">
                      {mentor?.name || "Mentor"}
                    </span>
                    <span className="block text-[11px] font-Poppins text-brand-600 dark:text-brand-400">
                      {creatingConversation ? "Opening…" : "Message your mentor"}
                    </span>
                  </span>
                </button>
                <p className="mt-2 text-[10.5px] leading-snug text-surface-400 font-Poppins">
                  Private — only you and your mentor can see this chat.
                </p>
                </>
              )}
            </div>

            <div className="flex-1 overflow-y-auto min-h-0">
              {conversationsLoading && (
                <div className="flex items-center justify-center py-10 text-surface-400">
                  <FiLoader className="animate-spin" size={20} />
                </div>
              )}

              {!conversationsLoading && conversations.length === 0 && (
                <p className="text-center text-xs text-surface-400 font-Poppins py-10 px-4">
                  {isAdmin
                    ? "No conversations yet"
                    : "Start a conversation with a mentor below."}
                </p>
              )}

              {conversations.map((conversation: any) => {
                const isActive = conversation._id === activeId;
                return (
                  <button
                    key={conversation._id}
                    onClick={() => openConversation(conversation)}
                    className={`w-full flex items-start gap-3 px-4 py-3 text-left transition-colors border-l-2 ${
                      isActive
                        ? "bg-brand-50 dark:bg-brand-950/40 border-brand-500"
                        : "border-transparent hover:bg-surface-50 dark:hover:bg-surface-800"
                    }`}
                  >
                    <div className="relative shrink-0">
                      <SafeImage
                        src={peerAvatar(conversation)}
                        alt=""
                        width={36}
                        height={36}
                        className="w-9 h-9 rounded-full object-cover"
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13px] font-semibold font-Poppins text-navy dark:text-white truncate">
                          {peerName(conversation)}
                        </p>
                        <span className="text-[10px] text-surface-400 font-Poppins shrink-0">
                          {conversation.lastMessage?.createdAt
                            ? format(conversation.lastMessage.createdAt)
                            : ""}
                        </span>
                      </div>
                      <p className="text-[11px] text-surface-500 dark:text-surface-400 font-Poppins truncate mt-0.5">
                        {conversation.lastMessage
                          ? conversation.lastMessage.image
                            ? "📷 Photo"
                            : conversation.lastMessage.text
                          : "Say hello"}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Chat window */}
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            {!activeConversation ? (
              <div className="flex-1 flex flex-col items-center justify-center gap-3 text-surface-400">
                <FcPlanner size={48} />
                <p className="text-sm font-Poppins">
                  Select a conversation to start chatting
                </p>
              </div>
            ) : (
              <>
                {/* header */}
                <div className="px-4 py-3 border-b border-surface-100 dark:border-surface-800 flex items-center gap-3">
                  <SafeImage
                    src={peerAvatar(activeConversation)}
                    alt=""
                    width={36}
                    height={36}
                    className="w-9 h-9 rounded-full object-cover"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold font-Poppins text-navy dark:text-white truncate">
                      {peerName(activeConversation)}
                    </p>
                    <p className="text-[11px] text-surface-400 font-Poppins truncate">
                      {peer(activeConversation)?.role === "admin"
                        ? "Mentor"
                        : "Student"}
                    </p>
                  </div>
                </div>

                {/* messages */}
                <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 min-h-0 bg-surface-50/50 dark:bg-surface-800/20">
                  {messagesData?.messages?.length === 0 && (
                    <p className="text-center text-xs text-surface-400 font-Poppins py-6">
                      No messages yet. Start the conversation.
                    </p>
                  )}

                  {messagesData?.messages?.map((message: any, idx: number) => {
                    const mine = String(message.sender?._id || message.sender) === currentUserId;
                    return (
                      <div
                        key={message._id || idx}
                        className={`flex ${mine ? "justify-end" : "justify-start"}`}
                      >
                        <div
                          className={`max-w-[75%] rounded-2xl px-3.5 py-2 font-Poppins text-[13px] break-words ${
                            mine
                              ? "bg-brand-600 text-white rounded-br-sm"
                              : "bg-white dark:bg-surface-800 text-surface-800 dark:text-surface-200 rounded-bl-sm border border-surface-100 dark:border-surface-700"
                          }`}
                        >
                          {message.image?.url && (
                            <SafeImage
                              src={message.image.url}
                              alt=""
                              width={320}
                              height={240}
                              className="rounded-xl mb-1.5 max-h-48 w-auto object-contain"
                            />
                          )}
                          {message.text && <p>{message.text}</p>}
                          <span
                            className={`block text-[10px] mt-1 ${
                              mine
                                ? "text-white/60"
                                : "text-surface-400"
                            }`}
                          >
                            {format(message.createdAt)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* image preview */}
                {previewImage && (
                  <div className="px-4 pt-3">
                    <div className="relative inline-block">
                      <SafeImage
                        src={previewImage}
                        alt=""
                        width={200}
                        height={150}
                        className="rounded-xl max-h-28 w-auto object-contain"
                      />
                      <button
                        onClick={() => setPreviewImage(null)}
                        className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-red-500 text-white flex items-center justify-center"
                      >
                        <FiX size={13} />
                      </button>
                    </div>
                  </div>
                )}

                {/* input */}
                <div className="px-4 py-3 border-t border-surface-100 dark:border-surface-800">
                  <div className="flex items-end gap-2">
                    <label className="shrink-0 cursor-pointer w-10 h-10 rounded-xl border border-surface-200 dark:border-surface-700 flex items-center justify-center text-surface-500 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors">
                      <FiImage size={17} />
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={handleImagePick}
                      />
                    </label>
                    <textarea
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      placeholder="Type a message…"
                      rows={1}
                      className="flex-1 resize-none h-10 min-h-[40px] max-h-[100px] px-3 py-2.5 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border border-surface-200 dark:border-surface-700 rounded-xl outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10 text-navy dark:text-white placeholder:text-surface-400"
                    />
                    <button
                      onClick={handleSend}
                      disabled={sending || (!text.trim() && !previewImage)}
                      className="shrink-0 w-10 h-10 rounded-xl bg-brand-600 text-white flex items-center justify-center hover:bg-brand-700 transition-all disabled:opacity-50 disabled:cursor-not-allowed active:scale-[0.98]"
                    >
                      <FiSend size={16} />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Messages;