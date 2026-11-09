import { useGetHeroDataQuery } from "@/redux/features/layout/layoutApi";

// mirrors DEFAULT_CATEGORIES in backend/utils/categories.ts — only used until an
// admin saves a list under Quiz Categories
export const DEFAULT_QUIZ_CATEGORIES = [
  "Physics",
  "Chemistry",
  "Botany",
  "Zoology",
  "MAT",
  "CEE MODEL EXAM",
  "PAST PAPERS",
  "DAILY TEST",
];

// quizzes have their own website-managed list, separate from course categories
export const useQuizCategories = (): string[] => {
  const { data } = useGetHeroDataQuery("QuizCategories", {
    refetchOnMountOrArgChange: true,
  });
  if (!data) return [];
  if (!data.layout) return DEFAULT_QUIZ_CATEGORIES;
  return (data.layout.categories || [])
    .map((c: any) => String(c?.title ?? "").trim())
    .filter(Boolean);
};
