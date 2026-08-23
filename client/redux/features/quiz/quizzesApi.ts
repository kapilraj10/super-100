import { apiSlice } from "../api/apiSlice";

export const quizzesApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getQuizzes: builder.query({
      query: ({ category, examType, premium }: { category?: string; examType?: string; premium?: boolean }) => {
        const params = new URLSearchParams();
        if (category) params.set("category", category);
        if (examType) params.set("examType", examType);
        if (premium !== undefined && premium !== null)
          params.set("premium", String(premium));
        const qs = params.toString();
        return {
          url: `get-quizzes${qs ? `?${qs}` : ""}`,
          method: "GET",
          credentials: "include" as const,
        };
      },
    }),
    getQuizCategories: builder.query({
      query: () => ({
        url: "get-quiz-categories",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    getQuiz: builder.query({
      query: (id) => ({
        url: `get-quiz/${id}`,
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    startAttempt: builder.mutation({
      query: (quizId) => ({
        url: "start-attempt",
        method: "POST",
        body: { quizId },
        credentials: "include" as const,
      }),
    }),
    submitAttempt: builder.mutation({
      query: ({ attemptId, answers, timeTaken }) => ({
        url: `attempts/${attemptId}/submit`,
        method: "POST",
        body: { answers, timeTaken },
        credentials: "include" as const,
      }),
    }),
    getAttempt: builder.query({
      query: (id) => ({
        url: `attempts/${id}`,
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    getMyAttempts: builder.query({
      query: ({ page, limit }: { page?: number; limit?: number }) => {
        const params = new URLSearchParams();
        if (page) params.set("page", String(page));
        if (limit) params.set("limit", String(limit));
        const qs = params.toString();
        return {
          url: `my-attempts${qs ? `?${qs}` : ""}`,
          method: "GET",
          credentials: "include" as const,
        };
      },
    }),
  }),
});

export const {
  useGetQuizzesQuery,
  useGetQuizCategoriesQuery,
  useGetQuizQuery,
  useStartAttemptMutation,
  useSubmitAttemptMutation,
  useGetAttemptQuery,
  useGetMyAttemptsQuery,
} = quizzesApi;
