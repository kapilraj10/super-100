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
  }),
});

export const {
  useGetChatMentorQuery,
  useGetConversationsQuery,
  useGetOrCreateConversationMutation,
  useGetConversationMessagesQuery,
  useSendMessageMutation,
} = chatApi;