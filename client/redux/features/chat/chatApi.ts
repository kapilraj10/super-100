import { apiSlice } from "../api/apiSlice";

export const chatApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    // the mentor students chat with (name + photo)
    getChatMentor: builder.query<any, void>({
      query: () => ({
        url: "chat-mentor",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    // every admin is a mentor — students can chat with any of them
    getChatMentors: builder.query<any, void>({
      query: () => ({
        url: "chat-mentors",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    getConversations: builder.query({
      query: () => ({
        url: "conversations",
        method: "GET",
        credentials: "include" as const,
      }),
      providesTags: ["Conversation"],
    }),
    getOrCreateConversation: builder.mutation({
      query: (body: { recipientId?: string; mentor?: boolean }) => ({
        url: "conversation",
        method: "POST",
        body,
        credentials: "include" as const,
      }),
      invalidatesTags: ["Conversation"],
    }),
    getConversationMessages: builder.query({
      query: (conversationId: string) => ({
        url: `conversation/${conversationId}/messages`,
        method: "GET",
        credentials: "include" as const,
      }),
      providesTags: (result, _error, conversationId) =>
        result
          ? [
              { type: "Message", id: conversationId },
              "Conversation",
            ]
          : [{ type: "Message", id: conversationId }],
    }),
    sendMessage: builder.mutation({
      query: (body: {
        conversationId: string;
        text?: string;
        image?: string;
      }) => ({
        url: "conversation/message",
        method: "POST",
        body,
        credentials: "include" as const,
      }),
      invalidatesTags: (_result, _error, arg) => [
        "Conversation",
        { type: "Message", id: arg.conversationId },
      ],
    }),
    // admin only
    deleteConversation: builder.mutation({
      query: (conversationId: string) => ({
        url: `conversation/${conversationId}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
      invalidatesTags: ["Conversation"],
    }),
    // admin only
    deleteMessage: builder.mutation({
      query: (arg: { messageId: string; conversationId: string }) => ({
        url: `conversation/message/${arg.messageId}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
      invalidatesTags: (_result, _error, arg) => [
        "Conversation",
        { type: "Message", id: arg.conversationId },
      ],
    }),
  }),
});

export const {
  useGetChatMentorQuery,
  useGetChatMentorsQuery,
  useDeleteConversationMutation,
  useDeleteMessageMutation,
  useGetConversationsQuery,
  useGetOrCreateConversationMutation,
  useGetConversationMessagesQuery,
  useSendMessageMutation,
} = chatApi;