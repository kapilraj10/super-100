import LayoutModel from "../models/layout.model";

// used only until an admin saves a list under Customization → Categories
export const DEFAULT_CATEGORIES = [
  "Physics",
  "Chemistry",
  "Botany",
  "Zoology",
  "MAT",
  "CEE MODEL EXAM",
  "PAST PAPERS",
  "DAILY TEST",
];

const allowedFrom = async (type: string): Promise<string[]> => {
  const layout = await LayoutModel.findOne({ type }).lean();
  if (!layout) return DEFAULT_CATEGORIES;
  return (layout.categories || [])
    .map((c: any) => String(c?.title ?? "").trim())
    .filter(Boolean);
};

// the categories courses may use — managed under Customization → Categories
export const getAllowedCategories = () => allowedFrom("Categories");

export type QuizCategoryNode = { title: string; units: string[] };

// quizzes have their own list, each category with optional units
// (Physics → Mechanics) — managed under Quiz Categories
export const getQuizCategoryTree = async (): Promise<QuizCategoryNode[]> => {
  const layout = await LayoutModel.findOne({ type: "QuizCategories" }).lean();
  if (!layout) return DEFAULT_CATEGORIES.map((title) => ({ title, units: [] }));
  return (layout.categories || [])
    .map((c: any) => ({
      title: String(c?.title ?? "").trim(),
      units: (c?.units ?? []) as string[],
    }))
    .filter((c) => c.title);
};

export const getAllowedQuizCategories = async () =>
  (await getQuizCategoryTree()).map((c) => c.title);

const key = (value: unknown) =>
  String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();

// case/spacing-insensitive match to the canonical name; null if not allowed
export const matchCategory = (value: unknown, allowed: string[]) =>
  allowed.find((c) => key(c) === key(value)) ?? null;

// a unit is optional: blank gives "", a known unit its canonical name, else null
export const resolveUnit = (
  value: unknown,
  category: string,
  tree: QuizCategoryNode[],
): string | null => {
  if (!key(value)) return "";
  const units = tree.find((c) => c.title === category)?.units ?? [];
  return units.find((u) => key(u) === key(value)) ?? null;
};

export const unitError = (value: unknown, category: string) =>
  `"${value}" is not a unit of ${category}. Add it under Quiz Categories first.`;

export const categoryError = (
  allowed: string[],
  managedAt = "Customization → Categories",
) =>
  allowed.length
    ? `Category must be one of: ${allowed.join(", ")}`
    : `No categories set up yet. Add them under ${managedAt}.`;

export const quizCategoryError = (allowed: string[]) =>
  categoryError(allowed, "Quiz Categories");
