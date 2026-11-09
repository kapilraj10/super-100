"use client";
import React, { FC, useState } from "react";
import toast from "react-hot-toast";
import { styles } from "@/app/styles/style";
import {
  useEditLayoutMutation,
  useGetHeroDataQuery,
} from "@/redux/features/layout/layoutApi";
import { useQuizCategories } from "./quizCategories";

type Props = {
  value: string;
  onChange: (category: string) => void;
};

// pick a quiz category, or add a new one without leaving the quiz form
const QuizCategorySelect: FC<Props> = ({ value, onChange }) => {
  const categories = useQuizCategories();
  const { refetch, isSuccess: loaded } = useGetHeroDataQuery("QuizCategories");
  const [editLayout, { isLoading: saving }] = useEditLayoutMutation();
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState("");

  const close = () => {
    setAdding(false);
    setDraft("");
  };

  const addCategory = async () => {
    const title = draft.trim().replace(/\s+/g, " ");
    if (!title) {
      toast.error("Enter a category name.");
      return;
    }
    const existing = categories.find(
      (c) => c.toLowerCase() === title.toLowerCase()
    );
    if (existing) {
      onChange(existing);
      close();
      return;
    }
    try {
      await editLayout({
        type: "QuizCategories",
        categories: [...categories, title].map((t) => ({ title: t })),
      }).unwrap();
      await refetch();
      onChange(title);
      toast.success("Category added.");
      close();
    } catch (err: any) {
      toast.error(err?.data?.message || "Could not add category");
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <label className={`${styles.label}`}>Quiz category *</label>
        <button
          type="button"
          disabled={!loaded}
          onClick={() => (adding ? close() : setAdding(true))}
          className="text-[13px] font-semibold text-brand-600 dark:text-brand-400 disabled:opacity-40"
        >
          {adding ? "Cancel" : "+ New category"}
        </button>
      </div>
      {adding ? (
        <div className="flex items-center gap-2">
          <input
            className={`${styles.input}`}
            value={draft}
            autoFocus
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void addCategory();
              }
            }}
            placeholder="e.g. Grand Test"
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => void addCategory()}
            className="mt-2 h-10 px-4 rounded bg-brand-600 text-white text-sm font-semibold disabled:opacity-50"
          >
            {saving ? "Adding…" : "Add"}
          </button>
        </div>
      ) : (
        <select
          name="category"
          className={`${styles.input}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">Select category</option>
          {/* keep a retired category visible so the admin sees why saving fails */}
          {value && !categories.includes(value) && (
            <option value={value} disabled>
              {value} (no longer a category)
            </option>
          )}
          {categories.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      )}
    </div>
  );
};

export default QuizCategorySelect;
