type MockFields = { mockDate?: string; mockStatus?: string | null };

export const isMockClosed = (quiz: MockFields) =>
  quiz.mockStatus === "upcoming" || quiz.mockStatus === "ended";

export const mockNotice = (quiz: MockFields): string | null => {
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
