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

export async function resetOnboarding(): Promise<void> {
  await AsyncStorage.multiRemove([
    KEYS.hasCompletedOnboarding,
    KEYS.examType,
    KEYS.targetYear,
  ]);
}
