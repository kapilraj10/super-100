import { apiSlice } from "../api/apiSlice";

type TrafficRange = { from: string; to: string };
type TrafficQuery = TrafficRange & { page?: number; limit?: number; ip?: string };

const queryString = (params: Record<string, string | number | undefined>) =>
  new URLSearchParams(
    Object.entries(params).reduce<Record<string, string>>((result, [key, value]) => {
      if (value !== undefined && value !== "") result[key] = String(value);
      return result;
    }, {})
  ).toString();

export const trafficApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getTrafficOverview: builder.query({
      query: (range: TrafficRange) =>
        `admin/traffic/overview?${queryString(range)}`,
      providesTags: ["Traffic"],
    }),
    getTrafficIps: builder.query({
      query: (params: TrafficQuery) =>
        `admin/traffic/ips?${queryString(params)}`,
      providesTags: ["Traffic"],
    }),
    getTrafficIpDetails: builder.query({
      query: ({ ip, ...range }: TrafficRange & { ip: string }) =>
        `admin/traffic/ips/${encodeURIComponent(ip)}?${queryString(range)}`,
      providesTags: ["Traffic"],
    }),
    getSecurityEvents: builder.query({
      query: (range: TrafficRange & { page?: number; limit?: number }) =>
        `admin/traffic/events?${queryString(range)}`,
      providesTags: ["Traffic"],
    }),
    getIpBlocks: builder.query({
      query: (params: { page?: number; limit?: number; active?: boolean }) =>
        `admin/traffic/blocks?${queryString({
          ...params,
          active:
            params.active === undefined ? undefined : String(params.active),
        })}`,
      providesTags: ["Traffic"],
    }),
    getSecurityAudit: builder.query({
      query: (params: { page?: number; limit?: number }) =>
        `admin/traffic/audit?${queryString(params)}`,
      providesTags: ["Traffic"],
    }),
    createIpBlock: builder.mutation({
      query: (body: {
        cidr: string;
        reason: string;
        expiresInHours?: number;
      }) => ({
        url: "admin/traffic/blocks",
        method: "POST",
        body,
      }),
      invalidatesTags: ["Traffic"],
    }),
    removeIpBlock: builder.mutation({
      query: (id: string) => ({
        url: `admin/traffic/blocks/${encodeURIComponent(id)}`,
        method: "DELETE",
      }),
      invalidatesTags: ["Traffic"],
    }),
  }),
});

export const {
  useGetTrafficOverviewQuery,
  useGetTrafficIpsQuery,
  useGetTrafficIpDetailsQuery,
  useGetSecurityEventsQuery,
  useGetIpBlocksQuery,
  useGetSecurityAuditQuery,
  useCreateIpBlockMutation,
  useRemoveIpBlockMutation,
} = trafficApi;
