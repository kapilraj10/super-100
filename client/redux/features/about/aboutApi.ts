import { apiSlice } from "../api/apiSlice";

export interface MediaRef {
  public_id?: string;
  url?: string;
}

export interface AboutContent {
  heading?: string;
  intro?: string;
  storyTitle?: string;
  story?: string;
  image?: MediaRef;
}

export interface TeamMember {
  _id: string;
  name: string;
  role: string;
  bio: string;
  photo?: MediaRef;
  order: number;
  isPublished: boolean;
}

export interface AboutPayload {
  heading?: string;
  intro?: string;
  storyTitle?: string;
  story?: string;
  // data URL to upload a new image, null to remove the current one
  image?: string | null;
}

export interface TeamMemberPayload {
  name?: string;
  role?: string;
  bio?: string;
  order?: number;
  isPublished?: boolean;
  photo?: string | null;
}

export const aboutApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getAbout: builder.query<{ success: boolean; about: AboutContent | null; team: TeamMember[] }, void>({
      query: () => ({ url: "about", method: "GET" }),
    }),
    updateAbout: builder.mutation<{ success: boolean }, AboutPayload>({
      query: (body) => ({ url: "admin/about", method: "PUT", body, credentials: "include" as const }),
    }),
    getAdminTeamMembers: builder.query<{ success: boolean; members: TeamMember[] }, void>({
      query: () => ({ url: "admin/team-members", method: "GET", credentials: "include" as const }),
    }),
    createTeamMember: builder.mutation<{ success: boolean }, TeamMemberPayload>({
      query: (body) => ({ url: "admin/team-member", method: "POST", body, credentials: "include" as const }),
    }),
    updateTeamMember: builder.mutation<{ success: boolean }, { id: string; data: TeamMemberPayload }>({
      query: ({ id, data }) => ({
        url: `admin/team-member/${id}`,
        method: "PUT",
        body: data,
        credentials: "include" as const,
      }),
    }),
    deleteTeamMember: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({ url: `admin/team-member/${id}`, method: "DELETE", credentials: "include" as const }),
    }),
  }),
});

export const {
  useGetAboutQuery,
  useUpdateAboutMutation,
  useGetAdminTeamMembersQuery,
  useCreateTeamMemberMutation,
  useUpdateTeamMemberMutation,
  useDeleteTeamMemberMutation,
} = aboutApi;
