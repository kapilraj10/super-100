import { createApi, fetchBaseQuery } from "@reduxjs/toolkit/query/react";
import { toast } from "react-hot-toast";
import { authCheckFinished, userLoggedIn } from "../auth/authSlice";
import { clearCsrfToken, getCsrfToken } from "../../../app/utils/csrf";

const rawBaseQuery = fetchBaseQuery({
  baseUrl: process.env.NEXT_PUBLIC_SERVER_URI,
  credentials: "include",
});

let lastRateLimitToast = 0;

const baseQuery: typeof rawBaseQuery = async (args, api, extraOptions) => {
  const request = typeof args === "string" ? { url: args } : args;
  const method = (request.method || "GET").toUpperCase();
  let requestWithCsrf = args;

  if (["POST", "PUT", "PATCH", "DELETE"].includes(method)) {
    try {
      const headers = new Headers();
      if (request.headers instanceof Headers) {
        request.headers.forEach((value, name) => headers.set(name, value));
      } else if (Array.isArray(request.headers)) {
        request.headers.forEach(([name, value]) => headers.set(name, value));
      } else if (request.headers) {
        Object.entries(request.headers).forEach(([name, value]) => {
          if (typeof value === "string") headers.set(name, value);
        });
      }
      headers.set("X-CSRF-Token", await getCsrfToken());
      requestWithCsrf = { ...request, headers };
    } catch (error) {
      return {
        error: {
          status: "CUSTOM_ERROR",
          error:
            error instanceof Error
              ? error.message
              : "Could not obtain a CSRF token",
        },
      };
    }
  }

  const result = await rawBaseQuery(requestWithCsrf, api, extraOptions);
  if (
    result.error &&
    result.error.status === 403 &&
    (result.error.data as { code?: string } | undefined)?.code ===
      "CSRF_TOKEN_REJECTED"
  ) {
    clearCsrfToken();
  }

  if (
    result.error &&
    "status" in result.error &&
    result.error.status === 429 &&
    typeof window !== "undefined"
  ) {
    const now = Date.now();
    if (now - lastRateLimitToast > 10_000) {
      lastRateLimitToast = now;
      toast.error("Too many requests. Please try again shortly.", {
        id: "rate-limited",
      });
    }
  }

  return result;
};

export const apiSlice = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Quiz", "Conversation", "Message", "Traffic"],
  endpoints: (builder) => ({
    refreshToken: builder.mutation({
      query: () => ({
        url: "refreshtoken",
        method: "POST",
        credentials: "include" as const,
      }),
    }),
    loadUser: builder.query({
      query: (data) => ({
        url: "me",
        method: "GET",
        credentials: "include" as const,
      }),
      async onQueryStarted(arg, { queryFulfilled, dispatch }) {
        try {
          const result = await queryFulfilled;
          dispatch(
            userLoggedIn({
              accessToken: result.data.accessToken,
              user: result.data.user,
            }),
          );
        } catch (error: any) {
          // auth check completed (signed out, offline or rate limited)
          dispatch(authCheckFinished());
        }
      },
    }),
  }),
});

export const { useRefreshTokenMutation, useLoadUserQuery } = apiSlice;
