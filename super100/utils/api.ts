import {
  clearAuthSession,
  getAccessToken,
  getAuthSession,
  getDeviceId,
  saveAuthSession,
  saveRefreshedAuthSession,
} from "@utils/storage";
import type {
  PlaybackPreferences,
  PlaybackPreferencesResult,
} from "@utils/playbackPreferences";

const BASE_URL = (process.env.EXPO_PUBLIC_API_URL as string | undefined) ?? "https://api.super100.online/api/v1";
// This app uses AsyncStorage/Bearer auth and must not share browser cookies.
const API_CREDENTIALS = "omit" as const;
const API_TIMEOUTS = {
  default: 20_000,
  login: 30_000,
} as const;

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  avatar: {
    public_id: string;
    url: string;
  };
  role: string;
  examType?: string;
  targetYear?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

interface ApiEnvelope {
  success: boolean;
  message?: string;
  code?: string;
  user?: AuthUser;
  playbackPreferences?: PlaybackPreferences;
  configured?: boolean;
  accessToken?: string;
  refreshToken?: string;
  activationToken?: string;
}

export class ApiError extends Error {
  status: number;
  code?: string;
  retryAt?: number;

  constructor(message: string, status: number, code?: string, retryAt?: number) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryAt = retryAt;
  }
}

export class ApiTimeoutError extends Error {
  constructor() {
    super("This is taking longer than usual. Please check your connection and try again.");
    this.name = "ApiTimeoutError";
  }
}

export class ApiNetworkError extends Error {
  constructor() {
    super("Unable to connect right now. Check your internet connection and try again.");
    this.name = "ApiNetworkError";
  }
}

export class ApiAbortError extends Error {
  constructor() {
    super("Request was cancelled.");
    this.name = "AbortError";
  }
}

const RATE_LIMIT_MESSAGE = "Too many requests. Please try again shortly.";
function retryAfterTime(header: string | null): number | undefined {
  if (!header) return;
  const now = Date.now();
  const time = /^\d+$/.test(header) ? now + Number(header) * 1000 : Date.parse(header);
  if (Number.isFinite(time)) return Math.max(now, time);
}

async function parseResponse(response: Response): Promise<ApiEnvelope> {
  let data: ApiEnvelope | null = null;
  try {
    data = (await response.json()) as ApiEnvelope;
  } catch {
    data = null;
  }
  if (!response.ok || !data?.success) {
    throw new ApiError(
      response.status === 429
        ? RATE_LIMIT_MESSAGE
        : (data?.message ?? "Something went wrong. Please try again."),
      response.status,
      data?.code,
      retryAfterTime(response.headers.get("Retry-After")),
    );
  }
  return data;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  auth?: boolean;
  allowRefreshRetry?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
}

async function rawRequest(
  path: string,
  {
    method = "GET",
    body,
    auth = false,
    timeoutMs = API_TIMEOUTS.default,
    signal,
  }: RequestOptions,
): Promise<{ data: ApiEnvelope; response: Response }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "x-device-id": await getDeviceId(),
  };

  if (auth) {
    const accessToken = await getAccessToken();
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
  }

  const controller = new AbortController();
  if (signal?.aborted) throw new ApiAbortError();
  const abortFromCaller = () => controller.abort();
  signal?.addEventListener("abort", abortFromCaller, { once: true });
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);
  let response: Response;
  let data: ApiEnvelope;
  try {
    try {
      response = await fetch(`${BASE_URL}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        credentials: API_CREDENTIALS,
        signal: controller.signal,
      });
      data = await parseResponse(response);
    } catch (error) {
      if (timedOut) throw new ApiTimeoutError();
      if (signal?.aborted || isAbortError(error)) throw new ApiAbortError();
      if (isNetworkFailure(error)) throw new ApiNetworkError();
      throw error;
    }
  } finally {
    clearTimeout(timeout);
    signal?.removeEventListener("abort", abortFromCaller);
  }

  return { data, response };
}

function isAbortError(error: unknown): boolean {
  return error instanceof Error && error.name === "AbortError";
}

function isNetworkFailure(error: unknown): boolean {
  return (
    error instanceof TypeError ||
    (error instanceof Error && /network request failed|fetch failed/i.test(error.message))
  );
}

async function refreshSession(): Promise<boolean> {
  const session = await getAuthSession();
  if (!session) return false;

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), API_TIMEOUTS.default);
    let response: Response;
    let data: ApiEnvelope;
    try {
      response = await fetch(`${BASE_URL}/refreshtoken`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-device-id": await getDeviceId(),
          Authorization: `Bearer ${session.refreshToken}`,
        },
        credentials: API_CREDENTIALS,
        signal: controller.signal,
      });
      data = await parseResponse(response);
    } finally {
      clearTimeout(timeout);
    }
    if (!data.accessToken || !data.refreshToken || !data.user) {
      throw new ApiError("Session refresh returned an incomplete response. Please try again.", 502);
    }

    return await saveRefreshedAuthSession(session.refreshToken, {
      user: data.user,
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      await clearAuthSession(session.refreshToken);
      return false;
    }
    if (isAbortError(error)) throw new ApiTimeoutError();
    if (isNetworkFailure(error)) throw new ApiNetworkError();
    throw error;
  }
}

// De-duplicates concurrent refresh calls — many in-flight requests may hit a
// 401 at the same time but we only want ONE /refreshtoken round-trip.
let refreshPromise: Promise<boolean> | null = null;

function refreshSessionOnce(): Promise<boolean> {
  if (!refreshPromise) {
    refreshPromise = refreshSession().finally(() => {
      refreshPromise = null;
    });
  }
  return refreshPromise;
}

function waitBeforeNetworkRetry(signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new ApiAbortError());
      return;
    }
    const abort = () => {
      clearTimeout(timer);
      reject(new ApiAbortError());
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", abort);
      resolve();
    }, 250 + Math.random() * 500);
    signal?.addEventListener("abort", abort, { once: true });
  });
}

async function request(
  path: string,
  options: RequestOptions = {},
): Promise<ApiEnvelope> {
  const method = options.method ?? "GET";
  let networkRetryUsed = false;
  let refreshRetryUsed = false;

  while (true) {
    try {
      return (await rawRequest(path, options)).data;
    } catch (error) {
      if (
        method === "GET" &&
        error instanceof ApiNetworkError &&
        !networkRetryUsed
      ) {
        networkRetryUsed = true;
        await waitBeforeNetworkRetry(options.signal);
        continue;
      }

      if (error instanceof ApiError && error.status === 429) throw error;

      const isAuthFailure =
        error instanceof ApiError &&
        options.auth &&
        options.allowRefreshRetry !== false &&
        error.status === 401;

      if (!isAuthFailure || refreshRetryUsed) throw error;

      refreshRetryUsed = true;
      const refreshed = await refreshSessionOnce();
      if (!refreshed) throw error;
    }
  }
}

// Registration — step 1: create pending account, backend emails a 4 digit code
export async function registerUser(payload: {
  name: string;
  email: string;
  phone: string;
  password: string;
}): Promise<{ message: string; activationToken: string }> {
  const data = await request("/registration", {
    method: "POST",
    body: payload,
  });
  if (!data.activationToken) {
    throw new ApiError("Registration failed. Please try again.", 500);
  }
  return {
    message:
      data.message ??
      "Please check your email for the verification code.",
    activationToken: data.activationToken,
  };
}

// Registration — step 2: verify the emailed code to activate the account
export async function activateAccount(payload: {
  activationToken: string;
  otp: string;
}): Promise<void> {
  await request("/activate-user", {
    method: "POST",
    body: {
      activation_token: payload.activationToken,
      activation_code: payload.otp.trim(),
    },
  });
}

export async function resendActivationOtp(
  activationToken: string,
): Promise<{ message: string; activationToken: string }> {
  const data = await request("/resend-activation-otp", {
    method: "POST",
    body: { activation_token: activationToken },
  });
  if (!data.activationToken) {
    throw new ApiError("Unable to resend the verification code.", 500);
  }
  return {
    message: data.message ?? "A new verification code was sent.",
    activationToken: data.activationToken,
  };
}

// Login — direct email + password login (no OTP). Returns the signed-in user
// and persists the refreshed token pair.
export async function loginUser(
  payload: {
    email: string;
    password: string;
  },
  signal?: AbortSignal,
): Promise<AuthUser> {
  const data = await request("/login", {
    method: "POST",
    body: payload,
    allowRefreshRetry: false,
    timeoutMs: API_TIMEOUTS.login,
    signal,
  });
  return persistTokens(data);
}

async function persistTokens(data: ApiEnvelope): Promise<AuthUser> {
  if (!data.user || !data.accessToken || !data.refreshToken) {
    throw new ApiError("Login failed. Please try again.", 500);
  }
  const user = data.user;
  await saveAuthSession({
    user,
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
  });
  return user;
}

// Phone notifications — tie this device's Expo push token to the user
export async function registerPushToken(token: string): Promise<void> {
  await request("/push-token", { method: "POST", body: { token }, auth: true });
}

export async function removePushToken(token: string): Promise<void> {
  await request("/push-token", {
    method: "DELETE",
    body: { token },
    auth: true,
    allowRefreshRetry: false,
  });
}

// Forgot password — backend emails a one-time reset link (web + app deep link)
export async function requestPasswordReset(email: string): Promise<string> {
  const data = await request("/forgot-password", {
    method: "POST",
    body: { email, platform: "app" },
  });
  return (
    data.message ??
    "If an account exists for this email, a password reset link has been sent."
  );
}

// Reset password with the token from the emailed link
export async function resetPassword(payload: {
  token: string;
  password: string;
}): Promise<string> {
  const data = await request("/reset-password", {
    method: "POST",
    body: payload,
  });
  return data.message ?? "Password reset successfully.";
}

// null = the server says the session is gone. Network/server errors are
// rethrown so callers can keep the cached session instead of discarding it.
export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const data = await request("/me", { auth: true });
    return data.user ?? null;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) {
      return null;
    }
    throw error;
  }
}

let currentUserPromise: Promise<AuthUser | null> | null = null;

export function fetchCurrentUserOnce(): Promise<AuthUser | null> {
  if (!currentUserPromise) {
    currentUserPromise = fetchCurrentUser().finally(() => {
      currentUserPromise = null;
    });
  }
  return currentUserPromise;
}

export async function logoutUser(): Promise<void> {
  try {
    await request("/logout", { method: "POST", auth: true });
  } catch {
    // best-effort: local session is cleared regardless
  } finally {
    await clearAuthSession();
  }
}

export async function deleteMyAccount(): Promise<void> {
  await request("/user/delete-my-account", { method: "DELETE", auth: true });
  await clearAuthSession();
}

// ---------------------------------------------------------------------------
// Domain types
// ---------------------------------------------------------------------------

export interface QuizSummary {
  _id: string;
  title: string;
  description: string;
  category: string;
  unit?: string;
  examType: string;
  mockDate?: string;
  mockStatus?: "upcoming" | "open" | "ended" | null;
  difficulty: "easy" | "medium" | "hard";
  durationMinutes: number;
  isPremium: boolean;
  isActive: boolean;
  totalMarks?: number;
  questionCount?: number;
  courseId?: string | null;
  createdAt?: string;
}

export const isMockClosed = (quiz: QuizSummary) =>
  quiz.mockStatus === "upcoming" || quiz.mockStatus === "ended";

export const mockNotice = (quiz: QuizSummary): string | null => {
  if (!quiz.mockStatus || !quiz.mockDate) return null;
  const date = new Date(`${quiz.mockDate}T00:00:00`).toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  if (quiz.mockStatus === "upcoming") return `Opens on ${date}`;
  if (quiz.mockStatus === "ended") return `Closed · held on ${date}`;
  return "Open today only";
};

export interface QuizQuestion {
  questionText: string;
  image?: string;
  options: string[];
  optionImages?: string[];
  marks: number;
}

export interface QuizDetail extends QuizSummary {
  questions?: QuizQuestion[];
}

export interface AttemptAnswerPayload {
  questionIndex: number;
  selectedIndex: number | null;
}

export interface AttemptStartInfo {
  attemptId: string;
  startedAt: string;
  timeRemaining?: number;
}

export interface AttemptQuizPayload {
  _id: string;
  title: string;
  durationMinutes: number;
  questionCount: number;
  questions: QuizQuestion[];
}

export interface QuizResultSummary {
  _id: string;
  quizId: string;
  quizTitle: string;
  score: number;
  totalMarks: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  timeTaken: number;
  submittedAt?: string;
}

export interface ReviewQuestion {
  questionIndex: number;
  questionText: string;
  image?: string;
  options: string[];
  optionImages?: string[];
  selectedIndex: number | null;
  correctIndex: number;
  explanation: string;
  isCorrect: boolean;
}

export interface AttemptDetail {
  _id: string;
  userId?: string;
  status: "in-progress" | "completed" | "expired";
  score: number;
  totalMarks: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  timeTaken: number;
  startedAt?: string;
  submittedAt?: string;
  quiz: { _id: string; title: string; category: string; examType: string };
  review?: ReviewQuestion[];
  reviewUnavailable?: boolean;
}

export interface DashboardStats {
  totalAttempts: number;
  quizzesAttempted: number;
  availableQuizzes: number;
  totalCorrect: number;
  totalWrong: number;
  totalSkipped: number;
  accuracy: number;
  averagePercentage: number;
  bestPercentage: number;
  points: number;
  rank: number | null;
  totalRankedUsers: number;
}

export interface SubscriptionStatus {
  hasActive: boolean;
  planName: string | null;
  planId?: string | null;
  status: string | null;
  startDate: string | null;
  endDate: string | null;
}

export interface DashboardData {
  stats: DashboardStats;
  subscription: SubscriptionStatus;
  recentAttempts: Array<{
    _id: string;
    quizId: string;
    quizTitle: string;
    score: number;
    totalMarks: number;
    percentage: number;
    submittedAt: string;
  }>;
  recommendedQuizzes: Array<{
    _id: string;
    title: string;
    category: string;
    difficulty: string;
    durationMinutes: number;
    questionCount: number;
    isPremium: boolean;
  }>;
}

export interface LeaderboardEntry {
  rank: number;
  userId: string;
  name: string;
  avatar?: { public_id: string; url: string };
  points: number;
  quizzesAttempted: number;
  accuracy: number;
}

export interface LeaderboardData {
  leaderboard: LeaderboardEntry[];
  total: number;
  page: number;
  totalPages: number;
  me: LeaderboardEntry | null;
  // the student one rank above "me" (may be on another page)
  ahead: LeaderboardEntry | null;
}

export const LEADERBOARD_PAGE_SIZE = 10;

// CEE toppers added by the admin (separate from the automatic test leaderboard)
export interface CeeRanker {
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

async function loadCeeRankers(): Promise<{ years: number[]; rankers: CeeRanker[] }> {
  const data = await request("/cee-rankers");
  const envelope = data as ApiEnvelope & { years?: number[]; rankers?: CeeRanker[] };
  return { years: envelope.years ?? [], rankers: envelope.rankers ?? [] };
}

let ceeRankersPromise: ReturnType<typeof loadCeeRankers> | null = null;

export function fetchCeeRankers(): ReturnType<typeof loadCeeRankers> {
  if (!ceeRankersPromise) {
    ceeRankersPromise = loadCeeRankers().finally(() => {
      ceeRankersPromise = null;
    });
  }
  return ceeRankersPromise;
}

export interface Plan {
  _id: string;
  name: string;
  description: string;
  price: number;
  durationDays: number;
  features: string[];
  isActive: boolean;
}

export interface AppNotification {
  _id: string;
  title: string;
  message: string;
  status: "unread" | "read";
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Quiz services
// ---------------------------------------------------------------------------

interface QuizzesEnvelope extends ApiEnvelope {
  quizzes?: QuizSummary[];
}
interface QuizEnvelope extends ApiEnvelope {
  quiz?: QuizDetail;
}
interface CategoriesEnvelope extends ApiEnvelope {
  categories?: string[];
}

export async function fetchQuizzes(filters?: {
  category?: string;
}): Promise<QuizSummary[]> {
  const query = filters?.category
    ? `?category=${encodeURIComponent(filters.category)}`
    : "";
  const data = await request(`/get-quizzes${query}`);
  return (data as QuizzesEnvelope).quizzes ?? [];
}

export async function fetchQuizCategories(): Promise<string[]> {
  const data = await request("/get-quiz-categories");
  return (data as CategoriesEnvelope).categories ?? [];
}

export async function fetchQuizDetail(quizId: string, includeQuestions = false): Promise<QuizDetail> {
  const data = await request(`/get-quiz/${quizId}${includeQuestions ? "" : "?summary=true"}`, { auth: true });
  const quiz = (data as QuizEnvelope).quiz;
  if (!quiz) throw new ApiError("Quiz not found", 404);
  return quiz;
}

// ---------------------------------------------------------------------------
// Attempt services
// ---------------------------------------------------------------------------

interface StartAttemptEnvelope extends ApiEnvelope {
  completedAttemptId?: string;
  attempt?: { _id: string; startedAt: string; timeRemaining?: number };
  quiz?: AttemptQuizPayload;
}

export async function startAttempt(
  quizId: string,
  resumeAttemptId?: string,
): Promise<{ attempt: AttemptStartInfo; quiz: AttemptQuizPayload } | { completedAttemptId: string }> {
  const data = await request("/start-attempt", {
    method: "POST",
    body: { quizId, resumeAttemptId },
    auth: true,
  });
  const envelope = data as StartAttemptEnvelope;
  if (envelope.completedAttemptId) return { completedAttemptId: envelope.completedAttemptId };
  if (!envelope.attempt || !envelope.quiz) {
    throw new ApiError("Could not start the quiz. Please try again.", 500);
  }
  return {
    attempt: {
      attemptId: String(envelope.attempt._id),
      startedAt: envelope.attempt.startedAt,
      timeRemaining: envelope.attempt.timeRemaining,
    },
    quiz: envelope.quiz,
  };
}

interface SubmitResultEnvelope extends ApiEnvelope {
  result?: SubmitResult;
}

export interface SubmitResult {
  _id: string;
  quizId: string;
  quizTitle: string;
  score: number;
  totalMarks: number;
  percentage: number;
  correctCount: number;
  wrongCount: number;
  skippedCount: number;
  timeTaken: number;
  submittedAt?: string;
}

export async function submitAttempt(
  attemptId: string,
  answers: AttemptAnswerPayload[],
): Promise<SubmitResult> {
  const data = await request(`/attempts/${attemptId}/submit`, {
    method: "POST",
    body: { answers },
    auth: true,
  });
  const result = (data as SubmitResultEnvelope).result;
  if (!result) throw new ApiError("Could not submit the quiz.", 500);
  return result as SubmitResult;
}

interface AttemptEnvelope extends ApiEnvelope {
  attempt?: AttemptDetail;
}

export async function fetchAttempt(attemptId: string, summary = false): Promise<AttemptDetail> {
  const data = await request(`/attempts/${attemptId}${summary ? "?summary=true" : ""}`, { auth: true });
  const attempt = (data as AttemptEnvelope).attempt;
  if (!attempt) throw new ApiError("Attempt not found", 404);
  return attempt;
}

interface AttemptsEnvelope extends ApiEnvelope {
  attempts?: Array<{
    _id: string;
    quizId: string;
    quizTitle: string;
    category: string;
    score: number;
    totalMarks: number;
    percentage: number;
    correctCount: number;
    wrongCount: number;
    skippedCount: number;
    timeTaken: number;
    submittedAt?: string;
  }>;
}

export type AttemptHistoryItem = NonNullable<
  AttemptsEnvelope["attempts"]
>[number];

// Mock tests the student took outside the app, logged by hand (date + marks)
export interface MockTest {
  _id: string;
  title: string;
  date: string; // "YYYY-MM-DD"
  marks: number;
  totalMarks: number;
  createdAt: string;
}

export async function fetchMockTests(): Promise<MockTest[]> {
  const data = await request("/mock-tests", { auth: true });
  return (data as ApiEnvelope & { tests?: MockTest[] }).tests ?? [];
}

export async function addMockTest(payload: {
  date: string;
  marks: number;
  totalMarks: number;
  title?: string;
}): Promise<MockTest> {
  const data = await request("/mock-tests", { method: "POST", body: payload, auth: true });
  const test = (data as ApiEnvelope & { test?: MockTest }).test;
  if (!test) throw new ApiError("Could not save the mock test.", 500);
  return test;
}

export async function deleteMockTest(id: string): Promise<void> {
  await request(`/mock-tests/${id}`, { method: "DELETE", auth: true });
}

export async function fetchMyAttempts(): Promise<AttemptHistoryItem[]> {
  const data = await request("/my-attempts?limit=50", { auth: true });
  return (data as AttemptsEnvelope).attempts ?? [];
}

// ---------------------------------------------------------------------------
// Dashboard / leaderboard
// ---------------------------------------------------------------------------

interface DashboardEnvelope extends ApiEnvelope {
  dashboard?: DashboardData;
}

export async function fetchDashboard(): Promise<DashboardData> {
  const data = await request("/my-dashboard", { auth: true });
  const dashboard = (data as DashboardEnvelope).dashboard;
  if (!dashboard) throw new ApiError("Could not load your dashboard.", 500);
  return dashboard;
}

interface LeaderboardEnvelope extends ApiEnvelope {
  leaderboard?: LeaderboardEntry[];
  total?: number;
  page?: number;
  totalPages?: number;
  me?: LeaderboardEntry | null;
  ahead?: LeaderboardEntry | null;
}

export async function fetchLeaderboard(
  category?: string,
  page = 1,
): Promise<LeaderboardData> {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(LEADERBOARD_PAGE_SIZE),
  });
  if (category) params.set("category", category);
  const data = await request(`/leaderboard?${params.toString()}`, { auth: true });
  const envelope = data as LeaderboardEnvelope;
  const leaderboard = envelope.leaderboard ?? [];
  const me = envelope.me ?? null;
  return {
    leaderboard,
    total: envelope.total ?? 0,
    page: envelope.page ?? page,
    totalPages: envelope.totalPages ?? 1,
    me,
    // older backends don't send "ahead" — fall back to this page's rows
    ahead:
      envelope.ahead !== undefined
        ? envelope.ahead
        : me
          ? leaderboard.find((e) => e.rank === me.rank - 1) ?? null
          : null,
  };
}

// ---------------------------------------------------------------------------
// Subscription / plans
// ---------------------------------------------------------------------------

interface PlansEnvelope extends ApiEnvelope {
  plans?: Plan[];
}

export async function fetchPlans(): Promise<Plan[]> {
  const data = await request("/plans");
  return (data as PlansEnvelope).plans ?? [];
}

interface SubscriptionEnvelope extends ApiEnvelope {
  subscription?: SubscriptionStatus;
}

export async function fetchSubscription(): Promise<SubscriptionStatus> {
  const data = await request("/subscription", { auth: true });
  const subscription = (data as SubscriptionEnvelope).subscription;
  if (!subscription) throw new ApiError("Could not load subscription.", 500);
  return subscription;
}

interface KhaltiInitiateEnvelope extends ApiEnvelope {
  pidx?: string;
  payment_url?: string;
}

export async function initiateSubscriptionPayment(
  planId: string,
): Promise<{ pidx?: string; paymentUrl?: string }> {
  const data = await request("/subscription/initiate-khalti", {
    method: "POST",
    body: { planId },
    auth: true,
  });
  const envelope = data as KhaltiInitiateEnvelope;
  if (!envelope.payment_url && !envelope.pidx) {
    throw new ApiError("Could not start the payment. Please try again.", 500);
  }
  return { pidx: envelope.pidx, paymentUrl: envelope.payment_url };
}

interface CreateSubscriptionEnvelope extends ApiEnvelope {
  message?: string;
  subscription?: { endDate: string; planName: string };
}

export async function activateSubscription(payload: {
  planId: string;
  pidx: string;
  transactionId?: string;
}): Promise<{ message: string; endDate?: string; planName?: string }> {
  const data = await request("/create-subscription", {
    method: "POST",
    body: {
      planId: payload.planId,
      payment_info: {
        provider: "khalti",
        pidx: payload.pidx,
        transaction_id: payload.transactionId,
      },
    },
    auth: true,
  });
  const envelope = data as CreateSubscriptionEnvelope;
  return {
    message:
      envelope.message ?? "Subscription activated successfully",
    endDate: envelope.subscription?.endDate,
    planName: envelope.subscription?.planName,
  };
}

// ---------------------------------------------------------------------------
// Notifications (user scoped)
// ---------------------------------------------------------------------------

interface NotificationsEnvelope extends ApiEnvelope {
  notifications?: AppNotification[];
  unreadCount?: number;
}

export async function fetchMyNotifications(): Promise<{
  notifications: AppNotification[];
  unreadCount: number;
}> {
  const data = await request("/get-my-notifications", { auth: true });
  const envelope = data as NotificationsEnvelope;
  return {
    notifications: envelope.notifications ?? [],
    unreadCount: envelope.unreadCount ?? 0,
  };
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  await request(`/update-my-notification/${notificationId}`, {
    method: "PUT",
    auth: true,
  });
}

export async function markAllNotificationsRead(): Promise<void> {
  await request("/mark-all-notifications-read", { method: "PUT", auth: true });
}

export async function deleteNotification(notificationId: string): Promise<void> {
  await request(`/delete-my-notification/${notificationId}`, {
    method: "DELETE",
    auth: true,
  });
}

// ---------------------------------------------------------------------------
// Profile
// ---------------------------------------------------------------------------

export async function updateProfileInfo(payload: {
  name?: string;
  examType?: string;
  targetYear?: string;
}): Promise<AuthUser> {
  const data = await request("/update-user-info", {
    method: "PUT",
    body: payload,
    auth: true,
  });
  if (!data.user) throw new ApiError("Could not update your profile.", 500);
  // keep local session in sync with the updated profile
  await saveAuthSessionPatch(data.user);
  return data.user;
}

async function saveAuthSessionPatch(user: AuthUser): Promise<void> {
  const session = await getAuthSession();
  if (session) {
    await saveAuthSession({ ...session, user });
  }
}

export async function changePassword(payload: {
  oldPassword: string;
  newPassword: string;
}): Promise<void> {
  await request("/update-user-password", {
    method: "PUT",
    body: payload,
    auth: true,
  });
}

export async function fetchPlaybackPreferences(): Promise<PlaybackPreferencesResult> {
  const data = await request("/playback-preferences", { auth: true });
  if (!data.playbackPreferences) {
    throw new ApiError("Could not load playback preferences.", 500);
  }
  return {
    preferences: data.playbackPreferences,
    configured: data.configured === true,
  };
}

export async function savePlaybackPreferences(
  preferences: PlaybackPreferences,
): Promise<void> {
  const data = await request("/playback-preferences", {
    method: "PUT",
    body: preferences,
    auth: true,
  });
  if (!data.playbackPreferences) {
    throw new ApiError("Could not save playback preferences.", 500);
  }
}

// ---------------------------------------------------------------------------
// Courses & video learning
// ---------------------------------------------------------------------------

export interface CourseLecture {
  _id: string;
  title: string;
  description?: string;
  videoSection?: string;
  // curriculum hierarchy: subject → unit → chapter (empty on older courses)
  subject?: string;
  unit?: string;
  chapter?: string;
  videoLength: number; // minutes
  videoPlayer?: string;
  videoUrl?: string;
  links?: { title: string; url: string }[];
  suggestion?: string;
}

export interface CourseThumbnail {
  public_id?: string;
  url?: string;
}

export interface CourseReview {
  user: { _id: string; name: string; avatar?: CourseThumbnail };
  rating: number;
  comment: string;
}

export interface Course {
  _id: string;
  name: string;
  description?: string;
  categories?: string;
  price: number;
  estimatedPrice?: number;
  thumbnail?: CourseThumbnail;
  tags?: string;
  level?: string;
  demoUrl?: string;
  benefits?: { title: string }[];
  prerequisites?: { title: string }[];
  reviews?: CourseReview[];
  ratings?: number;
  purchased?: number;
  lectureCount?: number;
  // subject-wise pricing; course price is the total of these
  subjectPrices?: SubjectPrice[];
  // subject-based batch (content lives in Subject → Chapter → Content)
  usesSubjects?: boolean;
  subjects?: string[];
  validityDays?: number;
}

export interface SubjectPrice {
  subject: string;
  price: number;
  estimatedPrice?: number;
}

export interface EnrolledCourse extends Course {
  lectureCount: number;
  progress: CourseProgressSummary;
  // false when only some subjects were bought
  fullAccess?: boolean;
  ownedSubjects?: string[];
}

// one individually purchasable subject (subject-wise listing)
export interface SubjectListing extends SubjectPrice {
  courseId: string;
  courseName: string;
  categories?: string;
  level?: string;
  thumbnail?: CourseThumbnail;
  lectureCount: number;
  chapterCount: number;
  totalMinutes?: number;
}

export interface CourseContentAccess {
  full: boolean;
  subjects: string[];
  lockedSubjects: string[];
}

export interface CourseProgressSummary {
  lecturesCompleted: number;
  totalLectures: number;
  percentage: number;
  completedLectureIds: string[];
  lastPositionByLecture: Record<string, number>;
}

interface CoursesEnvelope extends ApiEnvelope {
  courses: Course[];
}
interface MyCoursesEnvelope extends ApiEnvelope {
  courses: EnrolledCourse[];
}
interface CourseEnvelope extends ApiEnvelope {
  course: Course;
}
// course material (slide page / note document) — uploaded by admin, gated as
// paid content and returned only to enrolled/free/admin users
export interface CourseMaterial {
  title: string;
  public_id?: string;
  url: string;
  // curriculum hierarchy for chapter-wise grouping (empty on older courses)
  subject?: string;
  unit?: string;
  chapter?: string;
}
interface ContentEnvelope extends ApiEnvelope {
  content: CourseLecture[];
  progress: CourseProgressSummary;
  slides?: CourseMaterial[];
  notes?: CourseMaterial[];
  access?: CourseContentAccess;
}
interface ProgressEnvelope extends ApiEnvelope {
  progress: CourseProgressSummary;
}

export async function fetchCourses(): Promise<Course[]> {
  const data = await request("/get-courses");
  return (data as CoursesEnvelope).courses ?? [];
}

export async function fetchSubjects(): Promise<SubjectListing[]> {
  const data = await request("/get-subjects");
  return (data as ApiEnvelope & { subjects?: SubjectListing[] }).subjects ?? [];
}

export async function fetchMyCourses(): Promise<EnrolledCourse[]> {
  const data = await request("/my-courses", {
    method: "GET",
    auth: true,
  });
  return (data as MyCoursesEnvelope).courses ?? [];
}

export async function fetchCourseDetail(courseId: string): Promise<Course> {
  const data = await request(`/get-course/${courseId}`);
  const course = (data as CourseEnvelope).course;
  if (!course) throw new ApiError("Course not found.", 404);
  return course;
}

export async function fetchCourseContent(
  courseId: string
): Promise<{
  content: CourseLecture[];
  progress: CourseProgressSummary;
  slides: CourseMaterial[];
  notes: CourseMaterial[];
  access?: CourseContentAccess;
}> {
  const data = await request(`/get-course-content/${courseId}`, {
    method: "GET",
    auth: true,
  });
  const envelope = data as ContentEnvelope;
  return {
    content: envelope.content ?? [],
    progress: envelope.progress,
    slides: envelope.slides ?? [],
    notes: envelope.notes ?? [],
    access: envelope.access,
  };
}

// ---------------------------------------------------------------------------
// Subject-wise browsing inside a batch. Lock state comes from the backend.
// ---------------------------------------------------------------------------
export interface BatchSubject {
  _id: string;
  name: string;
  slug: string;
  description?: string;
  thumbnail?: CourseThumbnail;
  stats?: { chapters: number; videos: number; pdfs: number };
  locked: boolean;
}

export interface BatchSubjectsData {
  batch: { _id: string; name: string; price: number; validityDays?: number | null };
  access: { full: boolean; owned: boolean; expiresAt: string | null; expired: boolean };
  subjects: BatchSubject[];
}

export interface SubjectContentItem {
  _id: string;
  type: "video" | "pdf";
  title: string;
  description?: string;
  videoUrl?: string;
  videoLength?: number;
  file?: { public_id?: string; url?: string };
  materialKind?: "note" | "slide";
  isPreview?: boolean;
  locked: boolean;
}

export interface SubjectChapter {
  _id: string;
  title: string;
  unit?: string;
  contents: SubjectContentItem[];
}

export interface SubjectLiveClass {
  _id: string;
  title: string;
  scheduledAt: string;
  durationMinutes: number;
  status: string;
  hasMeeting: boolean;
  locked: boolean;
}

export interface BatchSubjectContent {
  batch: { _id: string; name: string; price: number };
  subject: { _id: string; name: string; description?: string; thumbnail?: CourseThumbnail };
  unlocked: boolean;
  chapters: SubjectChapter[];
  liveClasses: SubjectLiveClass[];
}

export async function fetchBatchSubjects(batchId: string): Promise<BatchSubjectsData> {
  const data = await request(`/batches/${batchId}/subjects`, { method: "GET", auth: true });
  return data as unknown as BatchSubjectsData;
}

export async function fetchBatchSubjectContent(
  batchId: string,
  subjectId: string
): Promise<BatchSubjectContent> {
  const data = await request(`/batches/${batchId}/subjects/${subjectId}`, {
    method: "GET",
    auth: true,
  });
  return data as unknown as BatchSubjectContent;
}

// per-course linked live classes + quizzes, with per-user unlock state.
// live classes never carry Zoom credentials; locked quizzes no questions.
export interface CourseLinkedLiveClass {
  _id: string;
  title: string;
  description?: string;
  scheduledAt: string;
  durationMinutes: number;
  status: "scheduled" | "live" | "completed" | "cancelled";
  courseId?: string;
  unlocked: boolean;
  hasMeeting?: boolean;
}

export interface CourseLinkedQuiz {
  _id: string;
  title: string;
  description: string;
  category: string;
  type?: string;
  examType?: string;
  difficulty: string;
  durationMinutes: number;
  isPremium: boolean;
  totalMarks: number;
  questionCount: number;
  courseId?: string;
  unlocked: boolean;
}

export interface CourseResources {
  owned: boolean;
  liveClasses: CourseLinkedLiveClass[];
  quizzes: CourseLinkedQuiz[];
  totals: { liveClasses: number; quizzes: number };
}

interface CourseResourcesEnvelope extends ApiEnvelope {
  owned?: boolean;
  liveClasses?: CourseLinkedLiveClass[];
  quizzes?: CourseLinkedQuiz[];
  totals?: { liveClasses: number; quizzes: number };
}

export async function fetchCourseResources(
  courseId: string
): Promise<CourseResources> {
  const data = await request(`/get-course-resources/${courseId}`, {
    method: "GET",
    auth: true,
  });
  const envelope = data as CourseResourcesEnvelope;
  return {
    owned: Boolean(envelope.owned),
    liveClasses: envelope.liveClasses ?? [],
    quizzes: envelope.quizzes ?? [],
    totals: envelope.totals ?? { liveClasses: 0, quizzes: 0 },
  };
}

export async function saveLectureProgress(
  courseId: string,
  payload: {
    lectureId: string;
    completed?: boolean;
    positionSeconds?: number;
    watchedSeconds?: number;
  }
): Promise<CourseProgressSummary> {
  const data = await request(`/update-course-progress/${courseId}`, {
    method: "PUT",
    body: payload,
    auth: true,
  });
  return (data as ProgressEnvelope).progress;
}

// ---------------------------------------------------------------------------
// Video source resolution
// ---------------------------------------------------------------------------
// `courseData[].videoUrl` can be one of:
//   1. a direct media URL (uploaded file, .mp4 / .m3u8 / .webm, Cloudinary)
//                                                                     → play as-is
//   2. a YouTube link                                      → not natively playable
//   3. a VdoCipher video ID (what admins usually paste)    → exchange for a
//      real stream URL via the backend, keeping the API secret server-side

const RESOLVED_SOURCE_TTL_MS = 10 * 60 * 1000;
const resolvedSourceCache = new Map<string, { url: string; at: number }>();

const isYouTubeUrl = (value: string): boolean =>
  /youtu\.?be/i.test(value);

// VdoCipher values are bare ids, so any non-YouTube link is a direct file —
// uploaded videos aren't guaranteed a recognisable extension or path
const isDirectMediaUrl = (value: string): boolean =>
  /^https?:\/\//i.test(value.trim()) && !isYouTubeUrl(value);

interface VideoSourceEnvelope extends ApiEnvelope {
  video?: { url?: string; sources?: string[] };
}

// How a lesson's stored `videoUrl` should be played on mobile:
//  - "native":    direct mp4/m3u8/Cloudinary/drive URL → expo-video
//  - "youtube":   YouTube embed inside a WebView
//  - "vdocipher": VdoCipher video ID → VdoCipher's DRM player inside a WebView
//                 (its streams are Widevine-encrypted, so ExoPlayer can't play
//                 them directly)
export type LessonVideoKind = "native" | "youtube" | "vdocipher";

export function lessonVideoKind(videoUrl: string): LessonVideoKind {
  if (isDirectMediaUrl(videoUrl)) return "native";
  if (isYouTubeUrl(videoUrl)) return "youtube";
  return "vdocipher";
}

export function youTubeVideoId(videoUrl: string): string | null {
  const match = videoUrl.match(
    /(?:youtu\.be\/|v\/|u\/\w\/|embed\/|shorts\/|live\/|watch\?v=|&v=)([A-Za-z0-9_-]{11})/,
  );
  return match ? match[1] : null;
}

export interface VdoCipherPlayback {
  otp: string;
  playbackInfo: string;
}

// short-lived OTP + playbackInfo for VdoCipher's embeddable player
export async function fetchVdoCipherPlayback(
  videoId: string,
): Promise<VdoCipherPlayback> {
  const data = (await request("/getVdoCipherOTP", {
    method: "POST",
    body: { videoId: videoId.trim() },
    auth: true,
  })) as ApiEnvelope & Partial<VdoCipherPlayback>;
  if (!data.otp || !data.playbackInfo) {
    throw new ApiError("Could not get a video access token.", 502);
  }
  return { otp: data.otp, playbackInfo: data.playbackInfo };
}

// Returns a directly playable stream URL for the stored `videoUrl`, or null
// when the lesson cannot be played natively (e.g. YouTube).
export async function resolveVideoSource(videoUrl?: string): Promise<string | null> {
  if (!videoUrl || typeof videoUrl !== "string") return null;

  if (isDirectMediaUrl(videoUrl)) return videoUrl;
  if (isYouTubeUrl(videoUrl)) return null;

  // otherwise treat as a VdoCipher video id — cache the resolved stream
  const cached = resolvedSourceCache.get(videoUrl);
  if (cached && Date.now() - cached.at < RESOLVED_SOURCE_TTL_MS) return cached.url;

  const data = await request("/resolve-video-url", {
    method: "POST",
    body: { videoId: videoUrl.trim() },
    auth: true,
  });
  const url = (data as VideoSourceEnvelope).video?.url;
  if (url) {
    resolvedSourceCache.set(videoUrl, { url, at: Date.now() });
    return url;
  }
  return null;
}

export const isPrivateR2PlaybackUrl = (value?: string | null): boolean =>
  typeof value === "string" &&
  (/\/api\/v1\/media\/(videos|hls|subtitles)\//.test(value) ||
    /\.r2\.cloudflarestorage\.com\//.test(value));

export async function refreshVideoPlaybackUrl(payload: {
  url: string;
  courseId?: string;
  contentId?: string;
  demo?: boolean;
  videoId?: string;
}): Promise<string> {
  const data = await request("/refresh-video-playback-url", {
    method: "POST",
    body: payload,
    auth: true,
  });
  const url = (data as any)?.video?.url;
  if (typeof url !== "string" || !url) {
    throw new ApiError("Could not refresh video URL.", 500);
  }
  return url;
}

// ---------------------------------------------------------------------------
// Study analytics ("kati ghanta padyo")
// ---------------------------------------------------------------------------

export interface DailyStudy {
  date: string;
  quizSeconds: number;
  videoSeconds: number;
  selfStudySeconds?: number;
  totalSeconds: number;
}

export interface QuizByTypeStat {
  type: string;
  attempts: number;
  averagePercentage: number;
  bestPercentage: number;
}

export interface CourseStudyStat {
  courseId: string;
  courseName: string;
  watchedSeconds: number;
  watchedHours: number;
  lecturesCompleted: number;
  totalLectures: number;
  percentage: number;
}

export interface MyAnalytics {
  totals: {
    quizSeconds: number;
    videoSeconds: number;
    selfStudySeconds?: number;
    totalSeconds: number;
    quizHours: number;
    videoHours: number;
    totalHours: number;
  };
  counts: {
    quizzesTaken: number;
    lecturesCompleted: number;
    coursesStarted: number;
  };
  quiz: {
    averagePercentage: number;
    bestPercentage: number;
  };
  quizByType: QuizByTypeStat[];
  courseStudy: CourseStudyStat[];
  streakDays: number;
  daily: DailyStudy[];
}

interface AnalyticsEnvelope extends ApiEnvelope {
  analytics: MyAnalytics;
}

export async function fetchMyAnalytics(): Promise<MyAnalytics> {
  const data = await request("/my-analytics", { method: "GET", auth: true });
  return (data as AnalyticsEnvelope).analytics;
}

// Routines published by the admin: "class" = teachers' class timetable,
// "study" = suggested study routine
export interface RoutineEntry {
  day: number; // 0 = Sunday … 6 = Saturday
  startTime: string; // "HH:MM" 24h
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

export async function fetchRoutines(): Promise<Routine[]> {
  const data = await request("/routines", { auth: true });
  return (data as ApiEnvelope & { routines?: Routine[] }).routines ?? [];
}

// Self-study sessions: "learn with Super100" (stopwatch) and
// "learn without Super100" (entered by hand)
export interface StudySession {
  _id: string;
  mode: "app" | "manual";
  subject: string;
  note: string;
  durationSeconds: number;
  date: string;
  createdAt: string;
}

export async function logStudySession(payload: {
  mode: "app" | "manual";
  durationSeconds: number;
  subject?: string;
  note?: string;
  date?: string;
  startedAt?: string;
}): Promise<StudySession> {
  const data = await request("/study-session", {
    method: "POST",
    body: payload,
    auth: true,
  });
  return (data as ApiEnvelope & { session: StudySession }).session;
}

export async function fetchMyStudySessions(): Promise<StudySession[]> {
  const data = await request("/study-sessions", { auth: true });
  return (data as ApiEnvelope & { sessions?: StudySession[] }).sessions ?? [];
}

// ---------------------------------------------------------------------------
// Live classes (Zoom meetings). Zoom credentials only ever come from the join
// endpoint — the app holds no Zoom secrets.
// ---------------------------------------------------------------------------

export interface LiveClass {
  _id: string;
  title: string;
  description?: string;
  courseId?: string;
  // "free" = every student; "courses" = only buyers of courseIds
  audience?: "free" | "courses";
  courseIds?: string[];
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

interface MeetingsEnvelope extends ApiEnvelope {
  meetings?: LiveClass[];
}

export async function fetchLiveClasses(): Promise<LiveClass[]> {
  const data = await request("/meetings", { auth: true });
  return (data as MeetingsEnvelope).meetings ?? [];
}

export async function createLiveClass(payload: {
  topic: string;
  description?: string;
  audience: "free" | "courses";
  courseIds?: string[];
  startTime: string;
  duration: number;
}): Promise<LiveClass> {
  const data = await request("/meetings", {
    method: "POST",
    body: payload,
    auth: true,
  });
  return (data as ApiEnvelope & { meeting: LiveClass }).meeting;
}

export async function deleteLiveClass(id: string): Promise<void> {
  await request(`/meetings/${id}`, { method: "DELETE", auth: true });
}

// signature + meeting credentials; the server picks host/participant role
export async function joinLiveClass(id: string): Promise<MeetingJoinPayload> {
  const data = await request(`/meetings/${id}/join`, {
    method: "POST",
    auth: true,
  });
  return data as unknown as MeetingJoinPayload;
}

// one-time, ~2 minute token for the WebView fallback page
export async function fetchMobileMeetingToken(id: string): Promise<string> {
  const data = await request(`/meetings/${id}/mobile-token`, {
    method: "POST",
    auth: true,
  });
  return (data as ApiEnvelope & { token: string }).token;
}

// students can join inside the window the server enforces; admins any time
export function canJoinLiveClass(
  item: LiveClass,
  isAdmin: boolean,
  now: number,
): boolean {
  if (!item.hasMeeting || item.status === "cancelled") return false;
  if (isAdmin) return true;
  if (item.status === "completed") return false;
  return (
    now >= new Date(item.joinOpensAt).getTime() &&
    now <= new Date(item.joinClosesAt).getTime()
  );
}

// ---------------------------------------------------------------------------
// Payments (QR + admin verification)
// ---------------------------------------------------------------------------

export interface PaymentMethodInfo {
  _id: string;
  name: string;
  accountName?: string;
  accountNumber?: string;
  instructions?: string;
  qrImage?: { public_id?: string; url?: string };
  isActive: boolean;
}

export type PaymentRecordStatus = "PENDING" | "APPROVED" | "REJECTED";

export interface PaymentRecord {
  _id: string;
  courseId: string;
  subject?: string;
  subjects?: string[];
  amount: number;
  transactionCode: string;
  status: PaymentRecordStatus;
  rejectionReason?: string;
  proof?: { public_id?: string; url?: string };
  createdAt: string;
  courseName?: string;
  methodName?: string;
}

export type CoursePaymentStatus = "OWNED" | "PENDING" | "REJECTED" | "AVAILABLE";

interface PaymentMethodsEnvelope extends ApiEnvelope {
  paymentMethods?: PaymentMethodInfo[];
}

export async function fetchPaymentMethods(): Promise<PaymentMethodInfo[]> {
  const data = await request("/get-payment-methods");
  return (data as PaymentMethodsEnvelope).paymentMethods ?? [];
}

export async function submitPayment(payload: {
  courseId?: string;
  subjects?: string[];
  planId?: string;
  methodId: string;
  amount: number;
  transactionCode: string;
  proofBase64: string;
}): Promise<string> {
  const data = await request("/submit-payment", {
    method: "POST",
    body: {
      type: payload.planId ? "PLAN" : "COURSE",
      ...(payload.planId
        ? { planId: payload.planId }
        : {
            courseId: payload.courseId,
            ...(payload.subjects?.length ? { subjects: payload.subjects } : {}),
          }),
      methodId: payload.methodId,
      amount: payload.amount,
      transactionCode: payload.transactionCode,
      proof: payload.proofBase64,
    },
    auth: true,
  });
  return (data as ApiEnvelope).message ?? "Payment submitted";
}

/** kept for compatibility — submits a course payment */
export async function submitCoursePayment(payload: {
  courseId: string;
  methodId: string;
  amount: number;
  transactionCode: string;
  proofBase64: string;
}): Promise<string> {
  return submitPayment({
    courseId: payload.courseId,
    methodId: payload.methodId,
    amount: payload.amount,
    transactionCode: payload.transactionCode,
    proofBase64: payload.proofBase64,
  });
}

interface PaymentsListEnvelope extends ApiEnvelope {
  payments?: PaymentRecord[];
}

export async function fetchMyPayments(): Promise<PaymentRecord[]> {
  const data = await request("/my-payments", { auth: true });
  return (data as PaymentsListEnvelope).payments ?? [];
}

export interface SubjectPurchaseState extends SubjectPrice {
  status: "OWNED" | "PENDING" | "AVAILABLE";
}

interface CoursePaymentStatusEnvelope extends ApiEnvelope {
  status?: CoursePaymentStatus;
  coursePrice?: number;
  fullPrice?: number;
  payableCoursePrice?: number;
  fullAccess?: boolean;
  ownedSubjects?: string[];
  subjects?: SubjectPurchaseState[];
  rejectionReason?: string;
}

export interface CoursePaymentState {
  status: CoursePaymentStatus;
  // amount due for the requested target (whole course, or `subject`)
  price?: number;
  fullPrice?: number;
  payableCoursePrice?: number;
  fullAccess: boolean;
  ownedSubjects: string[];
  subjects: SubjectPurchaseState[];
  rejectionReason?: string;
}

export async function fetchCoursePaymentStatus(
  courseId: string,
  subjects?: string[]
): Promise<CoursePaymentState> {
  const qs = subjects?.length
    ? `?${subjects.map((s) => `subject=${encodeURIComponent(s)}`).join("&")}`
    : "";
  const data = await request(`/payment-status/${courseId}${qs}`, { auth: true });
  const envelope = data as CoursePaymentStatusEnvelope;
  if (!envelope.status) throw new ApiError("Could not load payment status.", 500);
  return {
    status: envelope.status,
    price: envelope.coursePrice,
    fullPrice: envelope.fullPrice,
    payableCoursePrice: envelope.payableCoursePrice,
    fullAccess: Boolean(envelope.fullAccess),
    ownedSubjects: envelope.ownedSubjects ?? [],
    subjects: envelope.subjects ?? [],
    rejectionReason: envelope.rejectionReason,
  };
}

interface PlanPaymentStatusEnvelope extends ApiEnvelope {
  status?: CoursePaymentStatus;
  planPrice?: number;
  hasActiveSubscription?: boolean;
  activePlanName?: string;
  rejectionReason?: string;
}

export async function fetchPlanPaymentStatus(
  planId: string
): Promise<{
  status: CoursePaymentStatus;
  price?: number;
  rejectionReason?: string;
}> {
  const data = await request(`/payment-status-plan/${planId}`, { auth: true });
  const envelope = data as PlanPaymentStatusEnvelope;
  if (!envelope.status) throw new ApiError("Could not load payment status.", 500);
  return {
    status: envelope.status,
    price: envelope.planPrice,
    rejectionReason: envelope.rejectionReason,
  };
}

// ---------------------------------------------------------------------------
// Chat / Messages (mentor + students)
// ---------------------------------------------------------------------------

export interface ChatParticipant {
  _id: string;
  name: string;
  email?: string;
  role?: string;
  avatar?: { public_id?: string; url?: string };
}

export interface ChatConversation {
  _id: string;
  participants: ChatParticipant[];
  lastMessage: {
    text: string;
    image?: string;
    senderId: string;
    createdAt?: string;
  } | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface ChatMessage {
  _id: string;
  conversationId: string;
  sender: ChatParticipant | string;
  text: string;
  image: { public_id?: string; url?: string } | null;
  read: boolean;
  createdAt: string;
}

interface ConversationsEnvelope extends ApiEnvelope {
  conversations?: ChatConversation[];
}

interface ConversationEnvelope extends ApiEnvelope {
  conversation?: ChatConversation;
}

interface MessagesEnvelope extends ApiEnvelope {
  messages?: ChatMessage[];
  participants?: ChatParticipant[];
}

// the mentor students chat with (name + photo for the chat card)
export async function fetchChatMentor(): Promise<ChatParticipant | null> {
  const data = await request("/chat-mentor", { method: "GET", auth: true });
  return (data as ApiEnvelope & { mentor?: ChatParticipant | null }).mentor ?? null;
}

// every admin is a mentor — students can chat with any of them
export async function fetchChatMentors(): Promise<ChatParticipant[]> {
  const data = await request("/chat-mentors", { method: "GET", auth: true });
  return (data as ApiEnvelope & { mentors?: ChatParticipant[] }).mentors ?? [];
}

// admin only: removes the conversation and all of its messages
export async function deleteConversation(conversationId: string): Promise<void> {
  await request(`/conversation/${conversationId}`, { method: "DELETE", auth: true });
}

// admin only: removes one message
export async function deleteChatMessage(messageId: string): Promise<void> {
  await request(`/conversation/message/${messageId}`, { method: "DELETE", auth: true });
}

interface SentMessageEnvelope {
  success: boolean;
  message?: ChatMessage;
}

export async function fetchConversations(): Promise<ChatConversation[]> {
  const data = await request("/conversations", { method: "GET", auth: true });
  return (data as ConversationsEnvelope).conversations ?? [];
}

export async function startConversation(payload: {
  recipientId?: string;
  mentor?: boolean;
}): Promise<ChatConversation> {
  const data = await request("/conversation", {
    method: "POST",
    body: payload,
    auth: true,
  });
  const conversation = (data as ConversationEnvelope).conversation;
  if (!conversation) throw new ApiError("Could not open conversation.", 500);
  return conversation;
}

export async function fetchConversationMessages(
  conversationId: string
): Promise<ChatMessage[]> {
  return (await fetchConversationThread(conversationId)).messages;
}

// messages plus the conversation's participants (to show who you're chatting with)
export async function fetchConversationThread(
  conversationId: string
): Promise<{ messages: ChatMessage[]; participants: ChatParticipant[] }> {
  const data = await request(`/conversation/${conversationId}/messages`, {
    method: "GET",
    auth: true,
  });
  const envelope = data as MessagesEnvelope;
  return {
    messages: envelope.messages ?? [],
    participants: envelope.participants ?? [],
  };
}

export async function sendChatMessage(payload: {
  conversationId: string;
  text?: string;
  image?: string;
}): Promise<ChatMessage> {
  const data = await request("/conversation/message", {
    method: "POST",
    body: payload,
    auth: true,
  });
  const message = (data as SentMessageEnvelope).message;
  if (!message) throw new ApiError("Could not send message.", 500);
  return message;
}
