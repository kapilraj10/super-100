// A Mock test runs on one calendar date, stored as "YYYY-MM-DD" and compared in
// Nepal time so it opens and closes at local midnight wherever the server runs.
// Quiz and Exam types have no date. Mocks saved before dates existed have an
// empty mockDate and stay open until an admin gives them one.

export type MockStatus = "upcoming" | "open" | "ended";

const nepalDateFormatter = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kathmandu",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
});
export const nepalDateKey = (now: Date = new Date()): string => nepalDateFormatter.format(now);

export const isDateKey = (value: unknown): value is string => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
};

export const getMockStatus = (
  quiz: { type?: string; mockDate?: string },
  today?: string,
): MockStatus | null => {
  if (quiz.type !== "Mock" || !quiz.mockDate) return null;
  today ??= nepalDateKey();
  if (today < quiz.mockDate) return "upcoming";
  return today > quiz.mockDate ? "ended" : "open";
};

export const isMockClosed = (status: MockStatus | null) =>
  status === "upcoming" || status === "ended";

export const mockClosedMessage = (status: MockStatus | null, date?: string) =>
  status === "upcoming"
    ? `This mock test opens on ${date}.`
    : `This mock test was held on ${date} and is now closed.`;

// runs per request, after the cache: the status changes at midnight without any
// admin write, and a closed mock must not expose its questions
export const withMockStatus = <T extends { type?: string; mockDate?: string }>(quiz: T) => {
  const mockStatus = getMockStatus(quiz);
  return {
    ...quiz,
    mockStatus,
    ...(isMockClosed(mockStatus) ? { questions: [] } : {}),
  };
};
