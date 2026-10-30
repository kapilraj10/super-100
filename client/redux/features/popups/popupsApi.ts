import { apiSlice } from "../api/apiSlice";

export interface Popup {
  _id: string;
  title: string;
  message: string;
  image?: { public_id?: string; url?: string };
  linkUrl: string;
  linkText: string;
  isActive: boolean;
  notifiedCount?: number;
  createdAt: string;
}

export interface PopupPayload {
  title: string;
  message: string;
  image?: string; // data URL
  linkUrl: string;
  linkText: string;
  sendNotification: boolean;
}

export const popupsApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getActivePopup: builder.query<{ success: boolean; popup: Popup | null }, void>({
      query: () => ({ url: "active-popup", method: "GET" }),
    }),
    getAdminPopups: builder.query<{ success: boolean; popups: Popup[] }, void>({
      query: () => ({
        url: "admin/popups",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    createPopup: builder.mutation<{ success: boolean }, PopupPayload>({
      query: (body) => ({
        url: "create-popup",
        method: "POST",
        body,
        credentials: "include" as const,
      }),
    }),
    updatePopupStatus: builder.mutation<{ success: boolean }, { id: string; isActive: boolean }>({
      query: ({ id, isActive }) => ({
        url: `popup-status/${id}`,
        method: "PUT",
        body: { isActive },
        credentials: "include" as const,
      }),
    }),
    deletePopup: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `delete-popup/${id}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
    }),
  }),
});

export const {
  useGetActivePopupQuery,
  useGetAdminPopupsQuery,
  useCreatePopupMutation,
  useUpdatePopupStatusMutation,
  useDeletePopupMutation,
} = popupsApi;
