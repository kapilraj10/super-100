import { apiSlice } from "../api/apiSlice";

export const subscriptionsApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getPlans: builder.query({
      query: () => ({
        url: "plans",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    getSubscription: builder.query({
      query: () => ({
        url: "subscription",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    initiateKhaltiSubscription: builder.mutation({
      query: (planId) => ({
        url: "subscription/initiate-khalti",
        method: "POST",
        body: { planId },
        credentials: "include" as const,
      }),
    }),
    createSubscription: builder.mutation({
      query: ({ planId, payment_info }) => ({
        url: "create-subscription",
        method: "POST",
        body: { planId, payment_info },
        credentials: "include" as const,
      }),
    }),
  }),
});

export const {
  useGetPlansQuery,
  useGetSubscriptionQuery,
  useInitiateKhaltiSubscriptionMutation,
  useCreateSubscriptionMutation,
} = subscriptionsApi;
