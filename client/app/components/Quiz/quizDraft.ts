type QuizDraft = { attemptId: string; answers: Record<number, number> };

export function readQuizDraft(key: string): QuizDraft | null {
  try {
    const value = window.sessionStorage.getItem(key);
    return value ? JSON.parse(value) : null;
  } catch {
    return null;
  }
}

export function saveQuizDraft(key: string, draft: QuizDraft | null) {
  try {
    if (draft) window.sessionStorage.setItem(key, JSON.stringify(draft));
    else window.sessionStorage.removeItem(key);
  } catch {
    // The active page can still submit when browser storage is unavailable.
  }
}

export function quizError(error: unknown, fallback: string) {
  const response = error as { status?: number; data?: { message?: string } } | undefined;
  if (response?.status === 401) return "Your session expired. Sign in again to return to your quiz.";
  return response?.data?.message || fallback;
}
