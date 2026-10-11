require("dotenv").config();
import axios, { AxiosError, AxiosRequestConfig } from "axios";
import jwt from "jsonwebtoken";
import ErrorHandler from "../utils/ErrorHandler";

// ---------------------------------------------------------------------------
// config — validated once at startup (see assertZoomConfig in app.ts)
// ---------------------------------------------------------------------------

const REQUIRED_ZOOM_ENV = [
  "ZOOM_ACCOUNT_ID",
  "ZOOM_CLIENT_ID",
  "ZOOM_CLIENT_SECRET",
  "ZOOM_SDK_KEY",
  "ZOOM_SDK_SECRET",
] as const;

// throws with every missing variable listed so a misconfigured deploy fails
// loudly at boot instead of on the first "create meeting" click
export function assertZoomConfig(): void {
  const missing = REQUIRED_ZOOM_ENV.filter(
    (key) => !process.env[key] || !String(process.env[key]).trim()
  );
  if (missing.length) {
    throw new Error(
      `Zoom is not configured. Missing environment variable(s): ${missing.join(
        ", "
      )}. Add them to backend/.env (see .env.example).`
    );
  }
}

const env = (key: string) => String(process.env[key] || "").trim();

export const ZOOM_DEFAULT_TIMEZONE = () =>
  env("ZOOM_DEFAULT_TIMEZONE") || "Asia/Kathmandu";

export const ZOOM_DEFAULT_DURATION = () => {
  const value = Number(env("ZOOM_DEFAULT_DURATION"));
  return Number.isFinite(value) && value > 0 ? value : 40;
};

// Server-to-Server OAuth apps act on the account; "me" resolves to the app's
// owner. Override when meetings should be hosted by another licensed user.
const hostUser = () => env("ZOOM_HOST_USER_ID") || "me";

const ZOOM_OAUTH_URL = "https://zoom.us/oauth/token";
const ZOOM_API_URL = "https://api.zoom.us/v2";

// ---------------------------------------------------------------------------
// access token (Server-to-Server OAuth) — cached in memory per process
// ---------------------------------------------------------------------------

const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000;

let cachedToken: { value: string; expiresAt: number } | null = null;
let tokenRequest: Promise<string> | null = null;

export async function getAccessToken(forceRefresh = false): Promise<string> {
  if (
    !forceRefresh &&
    cachedToken &&
    Date.now() < cachedToken.expiresAt - TOKEN_REFRESH_MARGIN_MS
  ) {
    return cachedToken.value;
  }

  // de-duplicate concurrent refreshes — many requests may need a token at once
  if (!tokenRequest) {
    tokenRequest = (async () => {
      const basic = Buffer.from(
        `${env("ZOOM_CLIENT_ID")}:${env("ZOOM_CLIENT_SECRET")}`
      ).toString("base64");
      try {
        const { data } = await axios.post(ZOOM_OAUTH_URL, null, {
          params: {
            grant_type: "account_credentials",
            account_id: env("ZOOM_ACCOUNT_ID"),
          },
          headers: { Authorization: `Basic ${basic}` },
          timeout: 15000,
        });
        cachedToken = {
          value: data.access_token,
          expiresAt: Date.now() + Number(data.expires_in || 3600) * 1000,
        };
        return cachedToken.value;
      } catch (error) {
        cachedToken = null;
        const status = (error as AxiosError)?.response?.status;
        console.error(
          "Zoom OAuth token request failed:",
          status,
          (error as AxiosError)?.response?.data
        );
        throw new ErrorHandler(
          "Could not authenticate with Zoom. Check the Server-to-Server OAuth credentials.",
          502
        );
      } finally {
        tokenRequest = null;
      }
    })();
  }
  return tokenRequest;
}

// ---------------------------------------------------------------------------
// API wrapper — refresh + retry once on 401, clean messages for 404/429
// ---------------------------------------------------------------------------

const isMissingScope = (error: unknown) =>
  /does not contain scopes/i.test(
    (error as AxiosError<{ message?: string }>)?.response?.data?.message ?? ""
  );

async function zoomRequest<T>(
  config: AxiosRequestConfig,
  notFoundMessage = "Zoom meeting not found"
): Promise<T> {
  const send = async (token: string) =>
    axios.request<T>({
      baseURL: ZOOM_API_URL,
      timeout: 15000,
      ...config,
      headers: { ...(config.headers || {}), Authorization: `Bearer ${token}` },
    });

  try {
    let response;
    try {
      response = await send(await getAccessToken());
    } catch (error) {
      if ((error as AxiosError)?.response?.status !== 401 && !isMissingScope(error)) {
        throw error;
      }
      // token revoked/rotated early, or scopes were just added to the app
      // (a cached token keeps its old scopes) — refresh and retry exactly once
      response = await send(await getAccessToken(true));
    }
    return response.data;
  } catch (error) {
    if (error instanceof ErrorHandler) throw error;
    const response = (error as AxiosError<{ code?: number; message?: string }>)
      ?.response;
    const status = response?.status;
    const zoomMessage = response?.data?.message;
    console.error(
      `Zoom API ${config.method?.toUpperCase()} ${config.url} failed:`,
      status,
      response?.data || (error as Error)?.message
    );

    if (status === 404) throw new ErrorHandler(notFoundMessage, 404);
    if (status === 429) {
      throw new ErrorHandler(
        "Zoom rate limit reached. Please try again in a minute.",
        429
      );
    }
    if (status === 401) {
      throw new ErrorHandler(
        "Zoom rejected our credentials. Check the Server-to-Server OAuth app.",
        502
      );
    }
    if (isMissingScope(error)) {
      throw new ErrorHandler(
        `Zoom app is missing a required scope — add it in the Zoom Marketplace (Server-to-Server OAuth app → Scopes). ${zoomMessage}`,
        502
      );
    }
    if (status === 400 && zoomMessage) {
      throw new ErrorHandler(`Zoom: ${zoomMessage}`, 400);
    }
    throw new ErrorHandler(
      zoomMessage ? `Zoom error: ${zoomMessage}` : "Zoom is unavailable right now",
      502
    );
  }
}

// ---------------------------------------------------------------------------
// meetings
// ---------------------------------------------------------------------------

export interface CreatedZoomMeeting {
  id: string;
  password: string;
  startUrl: string;
  joinUrl: string;
}

// Zoom wants local wall-clock time for the given timezone, without offset
const toZoomLocalTime = (date: Date, timeZone: string): string => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}T${get("hour")}:${get(
    "minute"
  )}:${get("second")}`;
};

export async function createMeeting({
  topic,
  startTime,
  duration,
}: {
  topic: string;
  startTime: Date;
  duration?: number;
}): Promise<CreatedZoomMeeting> {
  const timezone = ZOOM_DEFAULT_TIMEZONE();
  const data = await zoomRequest<{
    id: number;
    password?: string;
    start_url: string;
    join_url: string;
  }>({
    method: "POST",
    url: `/users/${encodeURIComponent(hostUser())}/meetings`,
    data: {
      topic: topic.slice(0, 200),
      type: 2, // scheduled
      start_time: toZoomLocalTime(startTime, timezone),
      timezone,
      duration: duration || ZOOM_DEFAULT_DURATION(),
      settings: {
        join_before_host: false,
        waiting_room: false,
        mute_upon_entry: true,
        host_video: true,
        participant_video: false,
      },
    },
  }, "Zoom host user not found");

  return {
    id: String(data.id),
    password: data.password || "",
    startUrl: data.start_url,
    joinUrl: data.join_url,
  };
}

export async function deleteMeeting(meetingId: string): Promise<void> {
  await zoomRequest({
    method: "DELETE",
    url: `/meetings/${encodeURIComponent(meetingId)}`,
  });
}

// ZAK lets the Meeting SDK start the meeting as its host
export async function getZakToken(): Promise<string> {
  const data = await zoomRequest<{ token: string }>(
    {
      method: "GET",
      url: `/users/${encodeURIComponent(hostUser())}/token`,
      params: { type: "zak" },
    },
    "Zoom host user not found"
  );
  return data.token;
}

// ---------------------------------------------------------------------------
// Meeting SDK signature — role 1 = host, 0 = participant
// ---------------------------------------------------------------------------

export type ZoomRole = 0 | 1;

export function generateSdkSignature(
  meetingNumber: string,
  role: ZoomRole
): string {
  const iat = Math.floor(Date.now() / 1000) - 30;
  const exp = iat + 60 * 60 * 2;
  const sdkKey = env("ZOOM_SDK_KEY");
  return jwt.sign(
    {
      appKey: sdkKey,
      sdkKey,
      mn: meetingNumber,
      role,
      iat,
      exp,
      tokenExp: exp,
    },
    env("ZOOM_SDK_SECRET"),
    { algorithm: "HS256", header: { alg: "HS256", typ: "JWT" } }
  );
}

export const getSdkKey = () => env("ZOOM_SDK_KEY");
