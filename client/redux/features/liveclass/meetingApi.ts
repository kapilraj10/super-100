import { apiSlice } from "../api/apiSlice";

// a scheduled Zoom meeting ("live class"). Zoom credentials never appear
// here — they come from the join endpoint, right before joining.
export interface LiveClass {
  _id: string;
  title: string;
  description?: string;
  courseId?: string;
  // "free" = every student; "courses" = only buyers of courseIds
  audience: "free" | "courses";
  courseIds: string[];
  subjectId?: string | null;
  chapterId?: string | null;
  scheduledAt: string;
  durationMinutes: number;
  status: "scheduled" | "live" | "completed" | "cancelled";
  hasMeeting: boolean;
  joinOpensAt: string;
  joinClosesAt: string;
  // admin only
  zoomMeetingId?: string;
}

export interface MeetingJoinPayload {
  title: string;
  role: 0 | 1;
  signature: string;
  meetingNumber: string;
  password: string;
  sdkKey: string;
  userName: string;
  userEmail: string;
  zak?: string;
}

interface MeetingsEnvelope {
  success: boolean;
  meetings: LiveClass[];
}
interface MeetingEnvelope {
  success: boolean;
  meeting: LiveClass;
}

export const meetingApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getMeetings: builder.query<MeetingsEnvelope, void>({
      query: () => ({
        url: "meetings",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    createMeeting: builder.mutation<
      MeetingEnvelope,
      {
        topic: string;
        description?: string;
        audience: "free" | "courses";
        courseIds?: string[];
        subjectId?: string;
        chapterId?: string;
        startTime: string;
        duration: number;
      }
    >({
      query: (data) => ({
        url: "meetings",
        method: "POST",
        body: data,
        credentials: "include" as const,
      }),
    }),
    updateMeeting: builder.mutation<
      MeetingEnvelope,
      { id: string; status?: string; description?: string }
    >({
      query: ({ id, ...body }) => ({
        url: `meetings/${id}`,
        method: "PUT",
        body,
        credentials: "include" as const,
      }),
    }),
    deleteMeeting: builder.mutation<{ success: boolean; message: string }, string>({
      query: (id) => ({
        url: `meetings/${id}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
    }),
    joinMeeting: builder.mutation<MeetingJoinPayload, string>({
      query: (id) => ({
        url: `meetings/${id}/join`,
        method: "POST",
        credentials: "include" as const,
      }),
    }),
    // mobile WebView fallback — authenticated only by the one-time token
    joinMeetingWithMobileToken: builder.mutation<
      MeetingJoinPayload,
      { id: string; mobileToken: string }
    >({
      query: ({ id, mobileToken }) => ({
        url: `meetings/${id}/join`,
        method: "POST",
        body: { mobileToken },
        credentials: "omit" as const,
      }),
    }),
  }),
});

export const {
  useGetMeetingsQuery,
  useCreateMeetingMutation,
  useUpdateMeetingMutation,
  useDeleteMeetingMutation,
  useJoinMeetingMutation,
  useJoinMeetingWithMobileTokenMutation,
} = meetingApi;

// students can join inside the window the server enforces; admins any time
export const canJoinNow = (meeting: LiveClass, isAdmin: boolean) => {
  if (!meeting.hasMeeting || meeting.status === "cancelled") return false;
  if (isAdmin) return true;
  if (meeting.status === "completed") return false;
  const now = Date.now();
  return (
    now >= new Date(meeting.joinOpensAt).getTime() &&
    now <= new Date(meeting.joinClosesAt).getTime()
  );
};

export const apiErrorMessage = (error: unknown, fallback: string) =>
  (error as { data?: { message?: string } })?.data?.message || fallback;
