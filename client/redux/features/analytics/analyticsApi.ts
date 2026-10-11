import { apiSlice } from "../api/apiSlice";

export const analyticsApi = apiSlice.injectEndpoints({
    endpoints: (builder) => ({
        getCoursesAnalytics: builder.query({
            query: () => ({
                url: 'get-courses-analytics',
                method: 'GET',
                credentials: 'include' as const,
            }),
        }),
        getUsersAnalytics: builder.query({
            query: () => ({
                url: 'get-users-analytics',
                method: 'GET',
                credentials: 'include' as const,
            })
        }),
        getOrdersAnalytics: builder.query({
            query: () => ({
                url: 'get-orders-analytics',
                method: 'GET',
                credentials: 'include' as const,
            })
        }),
        // logged-in user's own study analytics (video + MCQ hours)
        getMyAnalytics: builder.query({
            query: () => ({
                url: 'my-analytics',
                method: 'GET',
                credentials: 'include' as const,
            }),
        }),
        // admin: every student's study time for a range (today / 7 / 30 / all)
        getStudyOverview: builder.query({
            query: (range: string) => ({
                url: `admin/study-overview?range=${range}`,
                method: 'GET',
                credentials: 'include' as const,
            }),
        }),
        // admin: feed of stopwatch + manual study sessions across students
        getAllStudySessions: builder.query({
            query: ({ page = 1, mode = "" }: { page?: number; mode?: string }) => ({
                url: `admin/study-sessions?page=${page}&limit=20${mode ? `&mode=${mode}` : ""}`,
                method: 'GET',
                credentials: 'include' as const,
            }),
        }),
        // admin: study analytics for a specific user ("kati padyo" + quiz results)
        getUserStudyAnalytics: builder.query({
            query: (userId: string) => ({
                url: `user-study/${userId}`,
                method: 'GET',
                credentials: 'include' as const,
            }),
        }),
    }),
});

export const {
    useGetStudyOverviewQuery,
    useGetAllStudySessionsQuery,
    useGetCoursesAnalyticsQuery,
    useGetUsersAnalyticsQuery,
    useGetOrdersAnalyticsQuery,
    useGetMyAnalyticsQuery,
    useGetUserStudyAnalyticsQuery,
} = analyticsApi;