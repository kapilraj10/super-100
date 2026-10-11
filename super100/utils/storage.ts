import AsyncStorage from "@react-native-async-storage/async-storage";

import type { AuthUser } from "@utils/api";
import type { OnboardingPreferences } from "@screens/onboarding/onboarding.data";

const KEYS = {
  hasCompletedOnboarding: "hasCompletedOnboarding",
  examType: "examType",
  targetYear: "targetYear",
  accessToken: "accessToken",
  refreshToken: "refreshToken",
  authUser: "authUser",
  deviceId: "deviceId",
} as const;

export async function getOnboardingCompleted(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(KEYS.hasCompletedOnboarding)) === "true";
  } catch {
    return false;
  }
}

export async function getPreferences(): Promise<Partial<OnboardingPreferences>> {
  try {
    const [examType, targetYear] = await AsyncStorage.multiGet([
      KEYS.examType,
      KEYS.targetYear,
    ]);
    return {
      examType: examType[1] ?? undefined,
      targetYear: targetYear[1] ?? undefined,
    };
  } catch {
    return {};
  }
}

export async function completeOnboarding(
  preferences: Partial<OnboardingPreferences>,
): Promise<void> {
  const entries: [string, string][] = [];
  if (preferences.examType !== undefined) {
    entries.push([KEYS.examType, preferences.examType]);
  }
  if (preferences.targetYear !== undefined) {
    entries.push([KEYS.targetYear, preferences.targetYear]);
  }
  entries.push([KEYS.hasCompletedOnboarding, "true"]);
  await AsyncStorage.multiSet(entries);
}

export interface AuthSession {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

export async function getAuthSession(): Promise<AuthSession | null> {
  try {
    const [[, accessToken], [, refreshToken], [, userJson]] =
      await AsyncStorage.multiGet([
        KEYS.accessToken,
        KEYS.refreshToken,
        KEYS.authUser,
      ]);
    if (!accessToken || !refreshToken || !userJson) return null;
    return {
      accessToken,
      refreshToken,
      user: JSON.parse(userJson) as AuthUser,
    };
  } catch {
    return null;
  }
}

export async function getAccessToken(): Promise<string | null> {
  try {
    return await AsyncStorage.getItem(KEYS.accessToken);
  } catch {
    return null;
  }
}

export async function saveAuthSession(session: AuthSession): Promise<void> {
  await AsyncStorage.multiSet([
    [KEYS.accessToken, session.accessToken],
    [KEYS.refreshToken, session.refreshToken],
    [KEYS.authUser, JSON.stringify(session.user)],
  ]);
}

export async function clearAuthSession(): Promise<void> {
  await AsyncStorage.multiRemove([
    KEYS.accessToken,
    KEYS.refreshToken,
    KEYS.authUser,
  ]);
}

// Stable per-install id sent as `x-device-id`, so the backend can tell a
// re-login from this phone apart from a login on a different device. Kept out
// of clearAuthSession on purpose — it must survive logout.
let cachedDeviceId: string | null = null;

export async function getDeviceId(): Promise<string> {
  if (cachedDeviceId) return cachedDeviceId;
  try {
    const stored = await AsyncStorage.getItem(KEYS.deviceId);
    if (stored) {
      cachedDeviceId = stored;
      return stored;
    }
  } catch {
    // fall through and generate one
  }
  const generated = "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
  });
  cachedDeviceId = generated;
  try {
    await AsyncStorage.setItem(KEYS.deviceId, generated);
  } catch {
    // in-memory id still works for this run
  }
  return generated;
}

export async function resetOnboarding(): Promise<void> {
  await AsyncStorage.multiRemove([
    KEYS.hasCompletedOnboarding,
    KEYS.examType,
    KEYS.targetYear,
  ]);
}

// ---------------------------------------------------------------------------
// Study materials the student has opened, per course (drives the "viewed"
// badges and the materials progress bar)
// ---------------------------------------------------------------------------

const viewedMaterialsKey = (courseId: string) => `viewedMaterials:${courseId}`;

export async function getViewedMaterials(courseId: string): Promise<string[]> {
  try {
    const raw = await AsyncStorage.getItem(viewedMaterialsKey(courseId));
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

export async function markMaterialViewed(
  courseId: string,
  url: string,
): Promise<string[]> {
  const viewed = await getViewedMaterials(courseId);
  if (viewed.includes(url)) return viewed;
  const next = [...viewed, url];
  try {
    await AsyncStorage.setItem(viewedMaterialsKey(courseId), JSON.stringify(next));
  } catch {
    // non-fatal — the badge just won't persist
  }
  return next;
}

// ---------------------------------------------------------------------------
// Weekly study goal (hours) shown on the progress screen
// ---------------------------------------------------------------------------

const WEEKLY_GOAL_KEY = "weeklyGoalHours";
export const DEFAULT_WEEKLY_GOAL_HOURS = 10;

export async function getWeeklyGoalHours(): Promise<number> {
  try {
    const raw = await AsyncStorage.getItem(WEEKLY_GOAL_KEY);
    const value = raw ? Number(raw) : NaN;
    return Number.isFinite(value) && value > 0 ? value : DEFAULT_WEEKLY_GOAL_HOURS;
  } catch {
    return DEFAULT_WEEKLY_GOAL_HOURS;
  }
}

export async function setWeeklyGoalHours(hours: number): Promise<void> {
  try {
    await AsyncStorage.setItem(WEEKLY_GOAL_KEY, String(hours));
  } catch {
    // non-fatal
  }
}
