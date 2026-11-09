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

export type QuizCategoryNode = { title: string; units: string[] };

// quizzes have their own website-managed list, separate from course categories;
// each category can hold units (Physics → Mechanics)
export const useQuizCategoryTree = (): QuizCategoryNode[] => {
  const { data } = useGetHeroDataQuery("QuizCategories", {
    refetchOnMountOrArgChange: true,
  });
  if (!data) return [];
  if (!data.layout) {
    return DEFAULT_QUIZ_CATEGORIES.map((title) => ({ title, units: [] }));
  }
  return (data.layout.categories || [])
    .map((c: any) => ({
      title: String(c?.title ?? "").trim(),
      units: (c?.units ?? []) as string[],
    }))
    .filter((c: QuizCategoryNode) => c.title);
};

export const useQuizCategories = (): string[] =>
  useQuizCategoryTree().map((c) => c.title);
