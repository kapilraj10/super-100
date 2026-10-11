import { apiSlice } from "../api/apiSlice";

export type RoutineType = "class" | "study";

export interface RoutineEntry {
  day: number; // 0 = Sunday … 6 = Saturday
  startTime: string; // "HH:MM"
  endTime: string;
  subject: string;
  teacher?: string;
  note?: string;
}

export interface Routine {
  _id: string;
  type: RoutineType;
  title: string;
  description: string;
  file?: { public_id?: string; url?: string; mimeType?: string; name?: string };
  entries: RoutineEntry[];
  isPublished: boolean;
  updatedAt: string;
}

export interface RoutinePayload {
  type?: RoutineType;
  title?: string;
  description?: string;
  entries?: RoutineEntry[];
  isPublished?: boolean;
  // data URL to upload a new file, null to remove the current one
  file?: string | null;
  fileName?: string;
}

export const routinesApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getAdminRoutines: builder.query<{ success: boolean; routines: Routine[] }, void>({
      query: () => ({
        url: "admin/routines",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    createRoutine: builder.mutation<{ success: boolean; routine: Routine }, RoutinePayload>({
      query: (body) => ({
        url: "admin/routine",
        method: "POST",
        body,
        credentials: "include" as const,
      }),
    }),
    updateRoutine: builder.mutation<
      { success: boolean; routine: Routine },
      { id: string; data: RoutinePayload }
    >({
      query: ({ id, data }) => ({
        url: `admin/routine/${id}`,
        method: "PUT",
        body: data,
        credentials: "include" as const,
      }),
    }),
    deleteRoutine: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `admin/routine/${id}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
    }),
  }),
});

export const {
  useGetAdminRoutinesQuery,
  useCreateRoutineMutation,
  useUpdateRoutineMutation,
  useDeleteRoutineMutation,
} = routinesApi;
