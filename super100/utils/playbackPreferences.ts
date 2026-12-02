import AsyncStorage from "@react-native-async-storage/async-storage";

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

const STORAGE_KEY = "playbackPreferences";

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

export async function readLocalPlaybackPreferences(): Promise<PlaybackPreferencesResult | null> {
  const saved = await AsyncStorage.getItem(STORAGE_KEY);
  if (!saved) return null;
  try {
    const parsed: unknown = JSON.parse(saved);
    return isPreferences(parsed)
      ? { preferences: parsed, configured: true }
      : null;
  } catch {
    return null;
  }
}

export async function writeLocalPlaybackPreferences(
  preferences: PlaybackPreferences
): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
}
