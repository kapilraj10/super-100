import { apiSlice } from "../api/apiSlice";
import { userLoggedIn, userLoggedOut, userRegistration } from "./authSlice";

type RegistrationResponse = {
  message: string;
  activationToken: string;
};

type RegistrationData = {
  name: string;
  email: string;
  phone: string;
  password: string;
};

type ResendActivationResponse = {
  success: boolean;
  message: string;
  activationToken: string;
};

export const authApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    // endpoints here
    register: builder.mutation<RegistrationResponse, RegistrationData>({
      query: (data) => ({
        url: "registration",
        method: "POST",
        body: data,
        credentials: "include" as const,
      }),
      async onQueryStarted(arg, { queryFulfilled, dispatch }) {
        try {
          const result = await queryFulfilled;
          dispatch(
            userRegistration({
              token: result.data.activationToken,
            }),
          );
        } catch (error: any) {
          // handled by RTK Query error state in components
        }
      },
    }),
    activation: builder.mutation({
      query: ({ activation_token, activation_code }) => ({
        url: "activate-user",
        method: "POST",
        body: {
          activation_token,
          activation_code,
        },
      }),
    }),
    resendActivationOtp: builder.mutation<
      ResendActivationResponse,
      { activation_token: string }
    >({
      query: ({ activation_token }) => ({
        url: "resend-activation-otp",
        method: "POST",
        body: { activation_token },
      }),
      async onQueryStarted(arg, { queryFulfilled, dispatch }) {
        try {
          const result = await queryFulfilled;
          dispatch(userRegistration({ token: result.data.activationToken }));
        } catch (error) {
          // handled by the verification component
        }
      },
    }),
    login: builder.mutation({
      query: ({ email, password }) => ({
        url: "login",
        method: "POST",
        body: {
          email,
          password,
        },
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
          // handled by RTK Query error state in components
        }
      },
    }),
    forgotPassword: builder.mutation<
      { success: boolean; message: string },
      { email: string }
    >({
      query: ({ email }) => ({
        url: "forgot-password",
        method: "POST",
        body: { email, platform: "web" },
      }),
    }),
    resetPassword: builder.mutation<
      { success: boolean; message: string },
      { token: string; password: string }
    >({
      query: (body) => ({
        url: "reset-password",
        method: "POST",
        body,
      }),
    }),
    logOut: builder.mutation<{ success: boolean; message: string }, void>({
      query: () => ({
        url: "logout",
        method: "POST",
        credentials: "include" as const,
      }),
      async onQueryStarted(arg, { queryFulfilled, dispatch }) {
        try {
          const result = await queryFulfilled;
          if (result.data?.success) {
            dispatch(userLoggedOut());
          }
        } catch (error: any) {
          // handled by the calling component
        }
      },
    }),
    deleteMyAccount: builder.mutation<{ success: boolean; message: string }, void>(
      {
        query: () => ({
          url: "user/delete-my-account",
          method: "DELETE",
          credentials: "include" as const,
        }),
        async onQueryStarted(arg, { queryFulfilled, dispatch }) {
          try {
            const result = await queryFulfilled;
            if (result.data?.success) {
              dispatch(userLoggedOut());
            }
          } catch (error: any) {
            // handled by RTK Query error state in components
          }
        },
      },
    ),
  }),
});

export const {
  useRegisterMutation,
  useActivationMutation,
  useResendActivationOtpMutation,
  useLoginMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation,
  useLogOutMutation,
  useDeleteMyAccountMutation,
} = authApi;
