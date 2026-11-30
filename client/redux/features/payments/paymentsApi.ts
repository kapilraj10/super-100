import { apiSlice } from "../api/apiSlice";

export interface PaymentMethod {
  _id: string;
  name: string;
  accountName?: string;
  accountNumber?: string;
  instructions?: string;
  qrImage?: { public_id?: string; url?: string };
  isActive: boolean;
}

export interface Payment {
  _id: string;
  userId: string;
  courseId: string;
  subject?: string;
  subjects?: string[];
  methodId: string;
  amount: number;
  transactionCode: string;
  proof?: { public_id?: string; url?: string };
  status: "PENDING" | "APPROVED" | "REJECTED";
  rejectionReason?: string;
  verifiedAt?: string;
  createdAt: string;
  courseName?: string;
  methodName?: string;
  userName?: string;
  userEmail?: string;
}

interface MethodsEnvelope {
  success: boolean;
  paymentMethods: PaymentMethod[];
}
interface MethodEnvelope {
  success: boolean;
  paymentMethod: PaymentMethod;
}
interface PaymentsEnvelope {
  success: boolean;
  payments: Payment[];
  pagination?: {
    page: number;
    pageSize: number;
    total: number;
    totalPages: number;
  };
  stats: {
    pendingCount: number;
    approvedCount: number;
    rejectedCount: number;
    totalRevenue: number;
  };
}
interface SubmitResponse {
  success: boolean;
  message: string;
  payment: { _id: string; status: string };
}
export type PurchaseStatus = "OWNED" | "PENDING" | "REJECTED" | "AVAILABLE";

export interface SubjectPurchase {
  subject: string;
  price: number;
  estimatedPrice?: number;
  status: Exclude<PurchaseStatus, "REJECTED">;
}

interface StatusEnvelope {
  success: boolean;
  status: PurchaseStatus;
  // amount due for the requested target (course or ?subject=)
  coursePrice: number;
  fullPrice?: number;
  payableCoursePrice?: number;
  fullAccess?: boolean;
  ownedSubjects?: string[];
  subjects?: SubjectPurchase[];
  rejectionReason?: string;
}

export const paymentsApi = apiSlice.injectEndpoints({
  endpoints: (builder) => ({
    getActivePaymentMethods: builder.query<MethodsEnvelope, void>({
      query: () => ({
        url: "get-payment-methods",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    getAdminPaymentMethods: builder.query<MethodsEnvelope, void>({
      query: () => ({
        url: "admin/get-payment-methods",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    createPaymentMethod: builder.mutation<
      MethodEnvelope,
      {
        name: string;
        accountName?: string;
        accountNumber?: string;
        instructions?: string;
        qrImage: string;
      }
    >({
      query: (body) => ({
        url: "admin/create-payment-method",
        method: "POST",
        body,
        credentials: "include" as const,
      }),
    }),
    updatePaymentMethod: builder.mutation<
      MethodEnvelope,
      {
        id: string;
        name?: string;
        accountName?: string;
        accountNumber?: string;
        instructions?: string;
        isActive?: boolean;
        qrImage?: string;
      }
    >({
      query: ({ id, ...body }) => ({
        url: `admin/update-payment-method/${id}`,
        method: "PUT",
        body,
        credentials: "include" as const,
      }),
    }),
    deletePaymentMethod: builder.mutation<
      { success: boolean; message: string },
      string
    >({
      query: (id) => ({
        url: `admin/delete-payment-method/${id}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
    }),

    submitPayment: builder.mutation<
      SubmitResponse,
      {
        courseId?: string;
        subjects?: string[];
        planId?: string;
        methodId: string;
        amount: number;
        transactionCode: string;
        proof: string;
      }
    >({
      query: ({ ...body }) => ({
        url: "submit-payment",
        method: "POST",
        body: { type: body.planId ? "PLAN" : "COURSE", ...body },
        credentials: "include" as const,
      }),
    }),
    getPlanPaymentStatus: builder.query<
      {
        success: boolean;
        status: "OWNED" | "PENDING" | "REJECTED" | "AVAILABLE";
        planPrice: number;
        rejectionReason?: string;
      },
      string
    >({
      query: (planId) => ({
        url: `payment-status-plan/${planId}`,
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    getMyPayments: builder.query<PaymentsEnvelope, void>({
      query: () => ({
        url: "my-payments",
        method: "GET",
        credentials: "include" as const,
      }),
    }),
    getCoursePaymentStatus: builder.query<
      StatusEnvelope,
      string | { courseId: string; subjects?: string[] }
    >({
      query: (arg) => ({
        url:
          typeof arg === "string"
            ? `payment-status/${arg}`
            : `payment-status/${arg.courseId}${
                arg.subjects?.length
                  ? `?${arg.subjects
                      .map((name) => `subject=${encodeURIComponent(name)}`)
                      .join("&")}`
                  : ""
              }`,
        method: "GET",
        credentials: "include" as const,
      }),
    }),

    getAdminPayments: builder.query<
      PaymentsEnvelope,
      {
        status?: string;
        q?: string;
        from?: string;
        to?: string;
        page?: number;
      } | undefined
    >({
      query: (filters) => {
        const params = new URLSearchParams();
        if (filters?.status) params.set("status", filters.status);
        if (filters?.q) params.set("q", filters.q);
        if (filters?.from) params.set("from", filters.from);
        if (filters?.to) params.set("to", filters.to);
        if (filters?.page) params.set("page", String(filters.page));
        const qs = params.toString();
        return {
          url: `admin/get-payments${qs ? `?${qs}` : ""}`,
          method: "GET",
          credentials: "include" as const,
        };
      },
    }),
    approvePayment: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `admin/approve-payment/${id}`,
        method: "POST",
        credentials: "include" as const,
      }),
    }),
    rejectPayment: builder.mutation<
      { success: boolean },
      { id: string; reason: string }
    >({
      query: ({ id, reason }) => ({
        url: `admin/reject-payment/${id}`,
        method: "POST",
        body: { reason },
        credentials: "include" as const,
      }),
    }),
    deletePayment: builder.mutation<{ success: boolean }, string>({
      query: (id) => ({
        url: `admin/delete-payment/${id}`,
        method: "DELETE",
        credentials: "include" as const,
      }),
    }),
  }),
});

export const {
  useGetActivePaymentMethodsQuery,
  useGetAdminPaymentMethodsQuery,
  useCreatePaymentMethodMutation,
  useUpdatePaymentMethodMutation,
  useDeletePaymentMethodMutation,
  useSubmitPaymentMutation,
  useGetMyPaymentsQuery,
  useGetCoursePaymentStatusQuery,
  useGetPlanPaymentStatusQuery,
  useGetAdminPaymentsQuery,
  useApprovePaymentMutation,
  useRejectPaymentMutation,
  useDeletePaymentMutation,
} = paymentsApi;
