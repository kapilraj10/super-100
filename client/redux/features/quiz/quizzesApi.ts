import { apiSlice } from "../api/apiSlice";

interface AdminMockResults {
  results: {
    _id: string;
    student: { name: string; email: string };
    score: number;
    totalMarks: number;
    percentage: number;
    submittedAt?: string;
  }[];
  page: number;
  total: number;
  totalPages: number;
}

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
        url: `get-quiz/${id}?summary=true`,
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    startAttempt: builder.mutation({
      query: ({ quizId, resumeAttemptId }: { quizId: string; resumeAttemptId?: string }) => ({
        url: "start-attempt",
        method: "POST",
        timeout: 15_000,
        body: { quizId, resumeAttemptId },
        credentials: "include" as const,
      }),
    }),
    submitAttempt: builder.mutation({
      query: ({ attemptId, answers }) => ({
        url: `attempts/${attemptId}/submit`,
        method: "POST",
        timeout: 15_000,
        body: { answers },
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

    // ─────────── ADMIN ───────────
    getAdminQuizzes: builder.query({
      query: () => ({
        url: "get-admin-quizzes",
        method: "GET",
        credentials: "include" as const,
      }),
      providesTags: ["Quiz"],
    }),
    getAdminQuiz: builder.query({
      query: (id: string) => ({
        url: `get-admin-quiz/${id}`,
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    getAdminMockResults: builder.query<AdminMockResults, { id: string; page: number }>({
      query: ({ id, page }) => ({
        url: `admin/mock-tests/${id}/results?page=${page}`,
        credentials: "include" as const,
      }),
      keepUnusedDataFor: 0,
    }),
    createQuiz: builder.mutation({
      query: (data) => ({
        url: "create-quiz",
        method: "POST",
        body: data,
        credentials: "include" as const,
      }),
      invalidatesTags: ["Quiz"],
    }),
    editQuiz: builder.mutation({
      query: ({ id, data }) => ({
        url: `edit-quiz/${id}`,
        method: "PUT",
        body: data,
        credentials: "include" as const,
      }),
      invalidatesTags: ["Quiz"],
    }),
    deleteQuiz: builder.mutation({
      query: (id) => ({
        url: `delete-quiz/${id}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
      invalidatesTags: ["Quiz"],
    }),
    downloadQuizTemplate: builder.query<Blob, void>({
      query: () => ({
        url: "quiz-template",
        method: "GET",
        responseHandler: (response: Response) => response.blob(),
        credentials: "include" as const,
      }),
    }),
    bulkImportQuiz: builder.mutation({
      query: (formData) => ({
        url: "bulk-import-quiz",
        method: "POST",
        body: formData,
        credentials: "include" as const,
      }),
      invalidatesTags: ["Quiz"],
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
  useGetAdminQuizzesQuery,
  useGetAdminQuizQuery,
  useGetAdminMockResultsQuery,
  useCreateQuizMutation,
  useEditQuizMutation,
  useDeleteQuizMutation,
  useDownloadQuizTemplateQuery,
  useLazyDownloadQuizTemplateQuery,
  useBulkImportQuizMutation,
} = quizzesApi;

// append tag types used by quizzesApi (typed at runtime via provider)
export const QUIZ_TAGS = ["Quiz"] as const;
