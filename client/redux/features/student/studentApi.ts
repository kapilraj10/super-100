import { apiSlice } from "../api/apiSlice";

// student self-service features the mobile app already has: routines,
// study tracker, outside mock-test scores and the public CEE rankers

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
  type: "class" | "study";
  title: string;
  description: string;
  file?: { url?: string; mimeType?: string; name?: string };
  entries: RoutineEntry[];
  updatedAt: string;
}

export interface StudySession {
  _id: string;
  mode: "app" | "manual";
  subject: string;
  note: string;
  durationSeconds: number;
  date: string;
  createdAt: string;
}

export interface MockTest {
  _id: string;
  title: string;
  date: string; // "YYYY-MM-DD"
  marks: number;
  totalMarks: number;
  createdAt: string;
}

export interface PublicCeeRanker {
  _id: string;
  name: string;
  rank: number;
  year: number;
  score?: number;
  college: string;
  district: string;
  message: string;
  photo?: { url?: string };
}

const auth = { credentials: "include" as const };

export const studentApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getMyRoutines: builder.query<{ routines: Routine[] }, void>({
      query: () => ({ url: "routines", method: "GET", ...auth }),
    }),
    getMyStudySessions: builder.query<{ sessions: StudySession[] }, void>({
      query: () => ({ url: "study-sessions", method: "GET", ...auth }),
    }),
    logStudySession: builder.mutation<
      { session: StudySession },
      {
        mode: "app" | "manual";
        durationSeconds: number;
        subject?: string;
        note?: string;
        date?: string;
        startedAt?: string;
      }
    >({
      query: (body) => ({ url: "study-session", method: "POST", body, ...auth }),
    }),
    getMyMockTests: builder.query<{ tests: MockTest[] }, void>({
      query: () => ({ url: "mock-tests", method: "GET", ...auth }),
    }),
    addMockTest: builder.mutation<
      { test: MockTest },
      { date: string; marks: number; totalMarks: number; title?: string }
    >({
      query: (body) => ({ url: "mock-tests", method: "POST", body, ...auth }),
    }),
    deleteMockTest: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({ url: `mock-tests/${id}`, method: "DELETE", ...auth }),
    }),
    getCeeRankers: builder.query<{ years: number[]; rankers: PublicCeeRanker[] }, void>({
      query: () => ({ url: "cee-rankers", method: "GET" }),
    }),
  }),
});

export const {
  useGetMyRoutinesQuery,
  useGetMyStudySessionsQuery,
  useLogStudySessionMutation,
  useGetMyMockTestsQuery,
  useAddMockTestMutation,
  useDeleteMockTestMutation,
  useGetCeeRankersQuery,
} = studentApi;
