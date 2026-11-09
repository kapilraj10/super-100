"use client";
import React, { FC, useState } from "react";
import toast from "react-hot-toast";
import { styles } from "@/app/styles/style";
import {
  useEditLayoutMutation,
  useGetHeroDataQuery,
} from "@/redux/features/layout/layoutApi";
import { QuizCategoryNode, useQuizCategoryTree } from "./quizCategories";

type AddableSelectProps = {
  label: string;
  emptyLabel: string;
  placeholder: string;
  options: string[];
  value: string;
  onChange: (value: string) => void;
  onAdd: (title: string) => Promise<void>;
  canAdd: boolean;
  disabled?: boolean;
};

// a select whose list can grow without leaving the quiz form
const AddableSelect: FC<AddableSelectProps> = ({
  label,
  emptyLabel,
  placeholder,
  options,
  value,
  onChange,
  onAdd,
  canAdd,
  disabled,
}) => {
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState("");

  const close = () => {
    setAdding(false);
    setDraft("");
  };

  const add = async () => {
    const title = draft.trim().replace(/\s+/g, " ");
    if (!title) {
      toast.error("Enter a name.");
      return;
    }
    const existing = options.find(
      (o) => o.toLowerCase() === title.toLowerCase()
    );
    if (existing) {
      onChange(existing);
      close();
      return;
    }
    setSaving(true);
    try {
      await onAdd(title);
      close();
    } catch (err: any) {
      toast.error(err?.data?.message || "Could not save");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between">
        <label className={`${styles.label}`}>{label}</label>
        <button
          type="button"
          disabled={!canAdd}
          onClick={() => (adding ? close() : setAdding(true))}
          className="text-[13px] font-semibold text-brand-600 dark:text-brand-400 disabled:opacity-40"
        >
          {adding ? "Cancel" : "+ New"}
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
                void add();
              }
            }}
            placeholder={placeholder}
          />
          <button
            type="button"
            disabled={saving}
            onClick={() => void add()}
            className="mt-2 h-10 px-4 rounded bg-brand-600 text-white text-sm font-semibold disabled:opacity-50"
          >
            {saving ? "Adding…" : "Add"}
          </button>
        </div>
      ) : (
        <select
          className={`${styles.input}`}
          value={value}
          disabled={disabled}
          onChange={(e) => onChange(e.target.value)}
        >
          <option value="">{emptyLabel}</option>
          {/* keep a retired value visible so the admin sees why saving fails */}
          {value && !options.includes(value) && (
            <option value={value} disabled>
              {value} (no longer available)
            </option>
          )}
          {options.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      )}
    </div>
  );
};

type Props = {
  value: string;
  unit: string;
  onChange: (patch: { category?: string; unit?: string }) => void;
};

// the Category → Unit pair; renders two grid cells
const QuizCategorySelect: FC<Props> = ({ value, unit, onChange }) => {
  const tree = useQuizCategoryTree();
  const { refetch, isSuccess: loaded } = useGetHeroDataQuery("QuizCategories");
  const [editLayout] = useEditLayoutMutation();
  const selected = tree.find((c) => c.title === value);

  const save = async (categories: QuizCategoryNode[]) => {
    await editLayout({ type: "QuizCategories", categories }).unwrap();
    await refetch();
  };

  return (
    <>
      <AddableSelect
        label="Quiz category *"
        emptyLabel="Select category"
        placeholder="e.g. Grand Test"
        options={tree.map((c) => c.title)}
        value={value}
        onChange={(category) => onChange({ category, unit: "" })}
        canAdd={loaded}
        onAdd={async (title) => {
          await save([...tree, { title, units: [] }]);
          onChange({ category: title, unit: "" });
          toast.success("Category added.");
        }}
      />
      <AddableSelect
        label="Unit"
        emptyLabel={value ? "No unit (full subject)" : "Select a category first"}
        placeholder="e.g. Mechanics"
        options={selected?.units ?? []}
        value={unit}
        disabled={!value}
        onChange={(next) => onChange({ unit: next })}
        canAdd={loaded && !!selected}
        onAdd={async (title) => {
          await save(
            tree.map((c) =>
              c.title === value ? { ...c, units: [...c.units, title] } : c
            )
          );
          onChange({ unit: title });
          toast.success("Unit added.");
        }}
      />
    </>
  );
};

export default QuizCategorySelect;
