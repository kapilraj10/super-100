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

// quizzes have their own list — managed under Quiz Categories
export const getAllowedQuizCategories = () => allowedFrom("QuizCategories");

const key = (value: unknown) =>
  String(value ?? "").trim().replace(/\s+/g, " ").toLowerCase();

// case/spacing-insensitive match to the canonical name; null if not allowed
export const matchCategory = (value: unknown, allowed: string[]) =>
  allowed.find((c) => key(c) === key(value)) ?? null;

export const categoryError = (
  allowed: string[],
  managedAt = "Customization → Categories",
) =>
  allowed.length
    ? `Category must be one of: ${allowed.join(", ")}`
    : `No categories set up yet. Add them under ${managedAt}.`;

export const quizCategoryError = (allowed: string[]) =>
  categoryError(allowed, "Quiz Categories");
