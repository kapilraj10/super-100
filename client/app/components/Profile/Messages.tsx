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
  FiTrash2,
  FiArrowLeft,
} from "react-icons/fi";
import {
  useGetChatMentorsQuery,
  useDeleteConversationMutation,
  useDeleteMessageMutation,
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
  // phones show either the list or the open chat, never both side by side
  const [mobileView, setMobileView] = useState<"list" | "chat">("list");
  const [openingMentorId, setOpeningMentorId] = useState<string | null>(null);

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
  const { data: mentorsData } = useGetChatMentorsQuery(undefined, { skip: isAdmin });
  const mentors: any[] = mentorsData?.mentors ?? [];
  const [deleteConversation] = useDeleteConversationMutation();
  const [deleteMessage] = useDeleteMessageMutation();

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

    const deletedHandler = (payload: any) => {
      refetchConversations();
      if (activeId && payload?.conversationId === activeId) {
        setActiveConversation(null);
        setMobileView("list");
      }
    };
    const messageDeletedHandler = (payload: any) => {
      refetchConversations();
      if (activeId && payload?.conversationId === activeId) {
        refetchMessages();
      }
    };

    socket.on("chatMessage", handler);
    socket.on("chatDeleted", deletedHandler);
    socket.on("chatMessageDeleted", messageDeletedHandler);

    return () => {
      socket.off("chatMessage", handler);
      socket.off("chatDeleted", deletedHandler);
      socket.off("chatMessageDeleted", messageDeletedHandler);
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
    setMobileView("chat");
  };

  const chatWithMentor = async (mentorId: string) => {
    setOpeningMentorId(mentorId);
    try {
      const result: any = await getOrCreateConversation({ recipientId: mentorId });
      if (result?.data?.conversation) {
        setActiveConversation(result.data.conversation);
        setMobileView("chat");
        refetchConversations();
      } else {
        toast.error(result?.error?.data?.message || "Couldn't open the chat. Please try again.");
      }
    } catch (error: any) {
      toast.error(error?.data?.message || "Couldn't open the chat. Please try again.");
    } finally {
      setOpeningMentorId(null);
    }
  };

  // admin only
  const handleDeleteConversation = async (conversation: any) => {
    if (!window.confirm(`Delete the whole chat with ${peerName(conversation)}? This can't be undone.`)) return;
    try {
      await deleteConversation(conversation._id).unwrap();
      if (conversation._id === activeId) {
        setActiveConversation(null);
        setMobileView("list");
      }
      toast.success("Chat deleted.");
    } catch (error: any) {
      toast.error(error?.data?.message || "Couldn't delete the chat.");
    }
  };

  // admin only
  const handleDeleteMessage = async (messageId: string) => {
    if (!activeId || !window.confirm("Delete this message?")) return;
    try {
      await deleteMessage({ messageId, conversationId: activeId }).unwrap();
    } catch (error: any) {
      toast.error(error?.data?.message || "Couldn't delete the message.");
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
    <div className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 shadow-soft-sm dark:shadow-none overflow-hidden h-[72vh] min-h-[440px] sm:h-[560px] flex flex-col">
      {/* empty: no user */}
      {!currentUserId ? (
        <div className="flex-1 flex items-center justify-center text-sm text-surface-400 font-Poppins">
          Loading messages…
        </div>
      ) : (
        <div className="flex flex-1 min-h-0">
          {/* Conversations list */}
          <div
            className={`${
              mobileView === "chat" ? "hidden md:flex" : "flex"
            } w-full md:w-[280px] md:shrink-0 md:border-r border-surface-100 dark:border-surface-800 flex-col min-h-0`}
          >
            <div className="p-4 border-b border-surface-100 dark:border-surface-800">
              <div className="flex items-center gap-2 text-navy dark:text-white font-Poppins font-semibold text-sm">
                <FiMessageSquare size={16} />
                Messages
              </div>
              {!isAdmin && (
                <>
                  <p className="mt-3 mb-2 text-[11px] font-semibold uppercase tracking-wide text-surface-400 font-Poppins">
                    Mentors
                  </p>
                  {mentors.length === 0 ? (
                    <p className="text-[11px] text-surface-400 font-Poppins">
                      No mentors available yet.
                    </p>
                  ) : (
                    <div className="flex md:flex-col gap-2 overflow-x-auto md:overflow-x-visible md:max-h-[168px] md:overflow-y-auto no-scrollbar -mx-1 px-1 pb-1">
                      {mentors.map((m: any) => (
                        <button
                          key={m._id}
                          onClick={() => chatWithMentor(String(m._id))}
                          disabled={!!openingMentorId}
                          className="shrink-0 md:shrink md:w-full flex items-center gap-2.5 p-2 pr-3 text-left rounded-xl border border-surface-200 dark:border-surface-700 hover:border-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/30 transition-all active:scale-[0.98] disabled:opacity-60"
                        >
                          <SafeImage
                            src={m.avatar}
                            alt=""
                            width={32}
                            height={32}
                            className="w-8 h-8 rounded-full object-cover shrink-0"
                          />
                          <span className="min-w-0">
                            <span className="block max-w-[140px] md:max-w-none text-[12.5px] font-semibold font-Poppins text-navy dark:text-white truncate">
                              {m.name || "Mentor"}
                            </span>
                            <span className="block text-[10.5px] font-Poppins text-brand-600 dark:text-brand-400">
                              {openingMentorId === String(m._id) ? "Opening…" : "Message"}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                  <p className="mt-2 text-[10.5px] leading-snug text-surface-400 font-Poppins">
                    Private — only you and the mentor team can see your chats.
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
                    : "Pick a mentor above to start a conversation."}
                </p>
              )}

              {conversations.map((conversation: any) => {
                const isActive = conversation._id === activeId;
                return (
                  <div
                    key={conversation._id}
                    className={`group flex items-center transition-colors border-l-2 ${
                      isActive
                        ? "bg-brand-50 dark:bg-brand-950/40 border-brand-500"
                        : "border-transparent hover:bg-surface-50 dark:hover:bg-surface-800"
                    }`}
                  >
                  <button
                    onClick={() => openConversation(conversation)}
                    className="flex-1 min-w-0 flex items-start gap-3 pl-4 pr-2 py-3 text-left"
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
                  {isAdmin && (
                    <button
                      onClick={() => handleDeleteConversation(conversation)}
                      title="Delete chat"
                      aria-label="Delete chat"
                      className="shrink-0 mr-2 p-2 rounded-lg text-surface-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-opacity"
                    >
                      <FiTrash2 size={14} />
                    </button>
                  )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Chat window */}
          <div
            className={`${
              mobileView === "list" ? "hidden md:flex" : "flex"
            } flex-1 flex-col min-w-0 min-h-0`}
          >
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
                <div className="px-3 sm:px-4 py-3 border-b border-surface-100 dark:border-surface-800 flex items-center gap-3">
                  <button
                    onClick={() => setMobileView("list")}
                    aria-label="Back to conversations"
                    className="md:hidden shrink-0 -ml-1 p-1.5 rounded-lg text-surface-500 hover:bg-surface-50 dark:hover:bg-surface-800"
                  >
                    <FiArrowLeft size={18} />
                  </button>
                  <SafeImage
                    src={peerAvatar(activeConversation)}
                    alt=""
                    width={36}
                    height={36}
                    className="w-9 h-9 rounded-full object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold font-Poppins text-navy dark:text-white truncate">
                      {peerName(activeConversation)}
                    </p>
                    <p className="text-[11px] text-surface-400 font-Poppins truncate">
                      {peer(activeConversation)?.role === "admin"
                        ? "Mentor"
                        : "Student"}
                    </p>
                  </div>
                  {isAdmin && (
                    <button
                      onClick={() => handleDeleteConversation(activeConversation)}
                      title="Delete chat"
                      className="shrink-0 inline-flex items-center gap-1.5 px-2.5 h-8 rounded-lg text-[12px] font-Poppins text-red-500 border border-red-200 dark:border-red-900/50 hover:bg-red-50 dark:hover:bg-red-950/30"
                    >
                      <FiTrash2 size={13} />
                      <span className="hidden sm:inline">Delete chat</span>
                    </button>
                  )}
                </div>

                {/* messages */}
                <div className="flex-1 overflow-y-auto px-3 sm:px-4 py-4 space-y-3 min-h-0 bg-surface-50/50 dark:bg-surface-800/20">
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
                        className={`group flex items-center gap-1 ${mine ? "justify-end" : "justify-start"}`}
                      >
                        {isAdmin && mine && message._id && (
                          <button
                            onClick={() => handleDeleteMessage(message._id)}
                            title="Delete message"
                            aria-label="Delete message"
                            className="shrink-0 p-1.5 rounded-lg text-surface-300 hover:text-red-500 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                          >
                            <FiTrash2 size={13} />
                          </button>
                        )}
                        <div
                          className={`max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2 font-Poppins text-[13px] break-words ${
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
                        {isAdmin && !mine && message._id && (
                          <button
                            onClick={() => handleDeleteMessage(message._id)}
                            title="Delete message"
                            aria-label="Delete message"
                            className="shrink-0 p-1.5 rounded-lg text-surface-300 hover:text-red-500 md:opacity-0 md:group-hover:opacity-100 transition-opacity"
                          >
                            <FiTrash2 size={13} />
                          </button>
                        )}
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
                <div className="px-3 sm:px-4 py-3 border-t border-surface-100 dark:border-surface-800">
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