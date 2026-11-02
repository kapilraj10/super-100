import { apiSlice } from "../api/apiSlice";

export const leaderboardApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getLeaderboard: builder.query({
      query: ({
        limit,
        category,
        page,
      }: {
        limit?: number;
        category?: string;
        page?: number;
      }) => {
        const params = new URLSearchParams();
        if (page) params.set("page", String(page));
        if (limit) params.set("limit", String(limit));
        if (category) params.set("category", category);
        const qs = params.toString();
        return {
          url: `leaderboard${qs ? `?${qs}` : ""}`,
          method: "GET",
          credentials: "include" as const,
        };
      },
    }),
    getLeaderboardCategories: builder.query({
      query: () => ({
        url: "leaderboard-categories",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
  }),
});

export const { useGetLeaderboardQuery, useGetLeaderboardCategoriesQuery } =
  leaderboardApi;
