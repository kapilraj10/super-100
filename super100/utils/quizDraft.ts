import AsyncStorage from "@react-native-async-storage/async-storage";

type QuizDraft = { attemptId: string; answers: Record<number, number> };

export async function readQuizDraft(key: string): Promise<QuizDraft | null> {
  try {
    const stored = await AsyncStorage.getItem(key);
    return stored ? JSON.parse(stored) : null;
  } catch {
    return null;
  }
}

export async function saveQuizDraft(key: string, draft: QuizDraft | null) {
  try {
    if (draft) await AsyncStorage.setItem(key, JSON.stringify(draft));
    else await AsyncStorage.removeItem(key);
  } catch {
    // The active screen can still submit when local storage is unavailable.
  }
}
