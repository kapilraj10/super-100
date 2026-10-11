import { apiSlice } from "../api/apiSlice";

export interface CeeRanker {
  _id: string;
  name: string;
  rank: number;
  year: number;
  score?: number;
  college: string;
  district: string;
  message: string;
  photo?: { public_id?: string; url?: string };
  isPublished: boolean;
}

export interface CeeRankerPayload {
  name?: string;
  rank?: number;
  year?: number;
  score?: number | null;
  college?: string;
  district?: string;
  message?: string;
  isPublished?: boolean;
  // data URL to upload a new photo, null to remove the current one
  photo?: string | null;
}

export const ceeRankersApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getAdminCeeRankers: builder.query<{ success: boolean; rankers: CeeRanker[] }, void>({
      query: () => ({
        url: "admin/cee-rankers",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    createCeeRanker: builder.mutation<{ success: boolean }, CeeRankerPayload>({
      query: (body) => ({
        url: "admin/cee-ranker",
        method: "POST",
        body,
        credentials: "include" as const,
      }),
    }),
    updateCeeRanker: builder.mutation<{ success: boolean }, { id: string; data: CeeRankerPayload }>({
      query: ({ id, data }) => ({
        url: `admin/cee-ranker/${id}`,
        method: "PUT",
        body: data,
        credentials: "include" as const,
      }),
    }),
    deleteCeeRanker: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `admin/cee-ranker/${id}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
    }),
  }),
});

export const {
  useGetAdminCeeRankersQuery,
  useCreateCeeRankerMutation,
  useUpdateCeeRankerMutation,
  useDeleteCeeRankerMutation,
} = ceeRankersApi;
