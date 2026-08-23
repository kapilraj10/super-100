import {
  clearAuthSession,
  getAccessToken,
  getAuthSession,
  saveAuthSession,
} from "@utils/storage";

const BASE_URL =
  (process.env.EXPO_PUBLIC_API_URL as string | undefined) ??
  "https://apilms.kapilrajkc.com.np/api/v1";

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  avatar: {
    public_id: string;
    url: string;
  };
  role: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

interface ApiEnvelope {
  success: boolean;
  message?: string;
  user?: AuthUser;
  accessToken?: string;
  refreshToken?: string;
  loginToken?: string;
  activationToken?: string;
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

const AUTH_FAILURE_PATTERN = "please login";

async function parseResponse(response: Response): Promise<ApiEnvelope> {
  let data: ApiEnvelope | null = null;
  try {
    data = (await response.json()) as ApiEnvelope;
  } catch {
    data = null;
  }
  if (!response.ok || !data?.success) {
    throw new ApiError(
      data?.message ?? "Something went wrong. Please try again.",
      response.status,
    );
  }
  return data;
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "DELETE";
  body?: unknown;
  auth?: boolean;
  allowRefreshRetry?: boolean;
}

async function rawRequest(
  path: string,
  { method = "GET", body, auth = false }: RequestOptions,
): Promise<{ data: ApiEnvelope; response: Response }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
  };

  if (auth) {
    const accessToken = await getAccessToken();
    if (accessToken) {
      headers.Authorization = `Bearer ${accessToken}`;
    }
  }

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return { data: await parseResponse(response), response };
}

async function refreshSession(): Promise<boolean> {
  const session = await getAuthSession();
  if (!session) return false;

  try {
    const response = await fetch(`${BASE_URL}/refreshtoken`, {
      method: "GET",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.refreshToken}`,
      },
    });
    const data = await parseResponse(response);
    if (!data.accessToken || !data.refreshToken || !data.user) return false;

    await saveAuthSession({
      user: data.user,
      accessToken: data.accessToken,
      refreshToken: data.refreshToken,
    });
    return true;
  } catch {
    await clearAuthSession();
    return false;
  }
}

async function request(
  path: string,
  options: RequestOptions = {},
): Promise<ApiEnvelope> {
  try {
    return (await rawRequest(path, options)).data;
  } catch (error) {
    const isAuthFailure =
      error instanceof ApiError &&
      options.auth &&
      options.allowRefreshRetry !== false &&
      error.message.toLowerCase().includes(AUTH_FAILURE_PATTERN);

    if (!isAuthFailure) throw error;

    const refreshed = await refreshSession();
    if (!refreshed) throw error;

    return (await rawRequest(path, options)).data;
  }
}

// Registration — step 1: create pending account, backend emails a 4 digit code
export async function registerUser(payload: {
  name: string;
  email: string;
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

// Login — step 1: verify credentials, backend emails a 6 digit code
export async function requestLoginOtp(payload: {
  email: string;
  password: string;
}): Promise<{ message: string; loginToken: string }> {
  const data = await request("/login", { method: "POST", body: payload });
  if (!data.loginToken) {
    throw new ApiError("Login failed. Please try again.", 500);
  }
  return {
    message: data.message ?? `We sent a verification code to your email`,
    loginToken: data.loginToken,
  };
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

// Login — step 2: verify the emailed code to start a session
export async function verifyLoginOtp(payload: {
  loginToken: string;
  otp: string;
}): Promise<AuthUser> {
  const data = await request("/verify-login", {
    method: "POST",
    body: { loginToken: payload.loginToken, otp: payload.otp.trim() },
  });
  return persistTokens(data);
}

export async function fetchCurrentUser(): Promise<AuthUser | null> {
  try {
    const data = await request("/me", { auth: true });
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function logoutUser(): Promise<void> {
  try {
    await request("/logout", { method: "GET", auth: true });
  } catch {
    // best-effort: local session is cleared regardless
  } finally {
    await clearAuthSession();
  }
}
