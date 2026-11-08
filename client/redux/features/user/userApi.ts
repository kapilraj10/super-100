import { apiSlice } from "../api/apiSlice";

export const userApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    updateAvatar: builder.mutation({
      query: (avatar) => ({
        url: "update-user-avatar",
        method: "PUT",
        body: { avatar },
        credentials: "include" as const,
      }),
    }),
    editProfile: builder.mutation({
      query: ({ name }) => ({
        url: "update-user-info",
        method: "PUT",
        body: {
          name,
        },
        credentials: "include" as const,
      }),
    }),
    updatePassword: builder.mutation({
      query: ({ oldPassword, newPassword }) => ({
        url: "update-user-password",
        method: "PUT",
        body: {
          oldPassword,
          newPassword,
        },
        credentials: "include" as const,
      }),
    }),
    getAllUsers: builder.query({
      query: () => ({
        url: "get-users",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    updateUserRole: builder.mutation({
      query: ({ email, role }) => ({
        url: "update-user",
        method: "PUT",
        body: { email, role },
        credentials: "include" as const,
      }),
    }),
    deleteUser: builder.mutation({
      query: (id) => ({
        url: `delete-user/${id}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
    }),
    // admin: a user's login sessions (one device at a time is allowed)
    getUserSessions: builder.query({
      query: (id: string) => ({
        url: `admin/users/${id}/sessions`,
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    removeUserSessions: builder.mutation({
      query: ({ id, sessionId }: { id: string; sessionId?: string }) => ({
        url: `admin/users/${id}/sessions${sessionId ? `/${sessionId}` : ""}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
    }),
    getMyNotifications: builder.query({
      query: () => ({
        url: "get-my-notifications",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    updateUserNotificationStatus: builder.mutation({
      query: (id) => ({
        url: `update-my-notification/${id}`,
        method: "PUT",
        credentials: "include" as const,
      }),
    }),
    markAllNotificationsRead: builder.mutation({
      query: () => ({
        url: "mark-all-notifications-read",
        method: "PUT",
        credentials: "include" as const,
      }),
    }),
    deleteUserNotification: builder.mutation({
      query: (id) => ({
        url: `delete-my-notification/${id}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
    }),
  }),
});

export const {
  useUpdateAvatarMutation,
  useEditProfileMutation,
  useUpdatePasswordMutation,
  useGetAllUsersQuery,
  useUpdateUserRoleMutation,
  useDeleteUserMutation,
  useGetUserSessionsQuery,
  useRemoveUserSessionsMutation,
  useGetMyNotificationsQuery,
  useUpdateUserNotificationStatusMutation,
  useMarkAllNotificationsReadMutation,
  useDeleteUserNotificationMutation
} = userApi;
