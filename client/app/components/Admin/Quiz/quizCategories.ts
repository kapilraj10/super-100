import { useGetHeroDataQuery } from "@/redux/features/layout/layoutApi";

// mirrors DEFAULT_CATEGORIES in backend/utils/categories.ts — only used until an
// admin saves a list under Customization → Categories
const DEFAULT_CATEGORIES = [
  "Physics",
  "Chemistry",
  "Botany",
  "Zoology",
  "MAT",
  "CEE MODEL EXAM",
  "PAST PAPERS",
  "DAILY TEST",
];

// quiz categories come from the same website-managed list as course categories
export const useQuizCategories = (): string[] => {
  const { data } = useGetHeroDataQuery("Categories", {
    refetchOnMountOrArgChange: true,
  });
  if (!data) return [];
  if (!data.layout) return DEFAULT_CATEGORIES;
  return (data.layout.categories || [])
    .map((c: any) => String(c?.title ?? "").trim())
    .filter(Boolean);
};
