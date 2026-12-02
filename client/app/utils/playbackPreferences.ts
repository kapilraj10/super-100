import { clearCsrfToken, getCsrfToken } from "./csrf";

export const PLAYBACK_RATES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const PLAYBACK_QUALITIES = [
  "auto",
  "144p",
  "240p",
  "360p",
  "480p",
  "720p",
  "1080p",
] as const;

export type PlaybackPreferences = {
  playbackRate: (typeof PLAYBACK_RATES)[number];
  preferredQuality: (typeof PLAYBACK_QUALITIES)[number];
  syncAcrossDevices: boolean;
};

export type PlaybackPreferencesResult = {
  preferences: PlaybackPreferences;
  configured: boolean;
};

export const DEFAULT_PLAYBACK_PREFERENCES: PlaybackPreferences = {
  playbackRate: 1,
  preferredQuality: "auto",
  syncAcrossDevices: true,
};

const STORAGE_KEY = "super100:playbackPreferences";
const LEGACY_RATE_KEY = "super100:playbackRate";

const isPreferences = (value: unknown): value is PlaybackPreferences => {
  if (!value || typeof value !== "object") return false;
  const preferences = value as Partial<PlaybackPreferences>;
  return (
    PLAYBACK_RATES.includes(preferences.playbackRate as PlaybackPreferences["playbackRate"]) &&
    PLAYBACK_QUALITIES.includes(
      preferences.preferredQuality as PlaybackPreferences["preferredQuality"]
    ) &&
    typeof preferences.syncAcrossDevices === "boolean"
  );
};

export function readLocalPlaybackPreferences(): PlaybackPreferencesResult {
  const saved = window.localStorage.getItem(STORAGE_KEY);
  if (saved) {
    try {
      const parsed: unknown = JSON.parse(saved);
      if (isPreferences(parsed)) return { preferences: parsed, configured: true };
    } catch {
      window.localStorage.removeItem(STORAGE_KEY);
    }
  }

  const legacyRate = Number(window.localStorage.getItem(LEGACY_RATE_KEY));
  if (PLAYBACK_RATES.includes(legacyRate as PlaybackPreferences["playbackRate"])) {
    return {
      preferences: { ...DEFAULT_PLAYBACK_PREFERENCES, playbackRate: legacyRate as PlaybackPreferences["playbackRate"] },
      configured: true,
    };
  }

  return { preferences: DEFAULT_PLAYBACK_PREFERENCES, configured: false };
}

export function writeLocalPlaybackPreferences(preferences: PlaybackPreferences): void {
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
  window.localStorage.setItem(LEGACY_RATE_KEY, String(preferences.playbackRate));
}

export async function fetchPlaybackPreferences(): Promise<PlaybackPreferencesResult | null> {
  const baseUrl = process.env.NEXT_PUBLIC_SERVER_URI;
  if (!baseUrl) return null;

  const response = await fetch(
    `${baseUrl.replace(/\/+$/, "")}/playback-preferences`,
    { credentials: "include", cache: "no-store" }
  );
  if (response.status === 401 || response.status === 403) return null;
  if (!response.ok) {
    throw new Error(`Could not load playback preferences (${response.status})`);
  }

  const data = (await response.json()) as {
    success?: boolean;
    configured?: boolean;
    playbackPreferences?: unknown;
  };
  if (!data.success || !isPreferences(data.playbackPreferences)) {
    throw new Error("The playback preferences response was invalid");
  }

  return {
    preferences: data.playbackPreferences,
    configured: data.configured === true,
  };
}

export async function savePlaybackPreferences(
  preferences: PlaybackPreferences
): Promise<boolean> {
  const baseUrl = process.env.NEXT_PUBLIC_SERVER_URI;
  if (!baseUrl) return false;
  const csrfToken = await getCsrfToken();
  const response = await fetch(
    `${baseUrl.replace(/\/+$/, "")}/playback-preferences`,
    {
      method: "PUT",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": csrfToken,
      },
      body: JSON.stringify(preferences),
    }
  );
  if (response.status === 401) return false;
  if (response.status === 403) {
    const data = (await response.json().catch(() => null)) as
      | { code?: string }
      | null;
    if (data?.code === "CSRF_TOKEN_REJECTED") clearCsrfToken();
  }
  if (!response.ok) {
    throw new Error(`Could not save playback preferences (${response.status})`);
  }
  return true;
}
