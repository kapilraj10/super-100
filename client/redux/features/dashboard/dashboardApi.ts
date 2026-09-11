import { apiSlice } from "../api/apiSlice";
import type { DashboardData, AnalyticsData } from "@/app/types";

export const dashboardApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getMyDashboard: builder.query<{ success: boolean; dashboard: DashboardData }, void>({
      query: () => ({
        url: "my-dashboard",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    getMyAnalytics: builder.query<{ success: boolean; analytics: AnalyticsData }, void>({
      query: () => ({
        url: "my-analytics",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
  }),
});

export const { useGetMyDashboardQuery, useGetMyAnalyticsQuery } = dashboardApi;