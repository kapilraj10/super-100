import { apiSlice } from "../api/apiSlice";

export interface LiveClass {
  _id: string;
  title: string;
  description?: string;
  courseId?: string;
  scheduledAt: string;
  durationMinutes: number;
  jitsiRoom?: string;
  joinUrl?: string;
  status: "scheduled" | "live" | "completed" | "cancelled";
}

interface LiveClassesEnvelope {
  success: boolean;
  liveClasses: LiveClass[];
}
interface LiveClassEnvelope {
  success: boolean;
  liveClass: LiveClass;
}

export const liveClassApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getLiveClasses: builder.query<LiveClassesEnvelope, void>({
      query: () => ({
        url: "get-live-classes",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    getAdminLiveClasses: builder.query<LiveClassesEnvelope, void>({
      query: () => ({
        url: "admin/get-live-classes",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    createLiveClass: builder.mutation<
      LiveClassEnvelope,
      {
        title: string;
        description?: string;
        courseId?: string;
        scheduledAt: string;
        durationMinutes: number;
        joinUrl?: string;
      }
    >({
      query: (data) => ({
        url: "admin/create-live-class",
        method: "POST",
        body: data,
        credentials: "include" as const,
      }),
    }),
    updateLiveClass: builder.mutation<
      LiveClassEnvelope,
      {
        id: string;
        title?: string;
        description?: string;
        scheduledAt?: string;
        durationMinutes?: number;
        status?: string;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `admin/update-live-class/${id}`,
        method: "PUT",
        body,
        credentials: "include" as const,
      }),
    }),
    deleteLiveClass: builder.mutation<{ success: boolean; message: string }, string>({
      query: (id) => ({
        url: `admin/delete-live-class/${id}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
    }),
  }),
});

export const {
  useGetLiveClassesQuery,
  useGetAdminLiveClassesQuery,
  useCreateLiveClassMutation,
  useUpdateLiveClassMutation,
  useDeleteLiveClassMutation,
} = liveClassApi;
