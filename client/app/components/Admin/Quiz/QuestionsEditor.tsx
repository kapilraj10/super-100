"use client";
import React, { useState } from "react";
import toast from "react-hot-toast";
import { styles } from "@/app/styles/style";
import { FiArrowDown, FiArrowUp, FiImage, FiPlus, FiTrash2, FiX } from "react-icons/fi";
import { clearCsrfToken, getCsrfToken } from "@/app/utils/csrf";

export const ANSWER_LETTERS = ["A", "B", "C", "D"] as const;

export type FormOption = { text: string; image: string };

export interface FormQuestion {
  key: string; // stable React key so reordering keeps per-card state (uploads)
  questionText: string;
  image: string;
  options: FormOption[]; // always 4 slots: A-D
  correctAnswer: string;
  explanation: string;
  marks: number;
  timePerQuestion: number;
}

let keySeq = 0;
const newKey = () => `q${Date.now()}-${keySeq++}`;

export const emptyQuestion = (): FormQuestion => ({
  key: newKey(),
  questionText: "",
  image: "",
  options: ANSWER_LETTERS.map(() => ({ text: "", image: "" })),
  correctAnswer: "A",
  explanation: "",
  marks: 1,
  timePerQuestion: 30,
});

// server question -> form question
export const toFormQuestion = (q: any): FormQuestion => ({
  key: newKey(),
  questionText: q.questionText || "",
  image: q.image || "",
  options: ANSWER_LETTERS.map((_, i) => ({
    text: q.options?.[i] || "",
    image: q.optionImages?.[i] || "",
  })),
  correctAnswer: ANSWER_LETTERS[q.correctIndex] || "A",
  explanation: q.explanation || "",
  marks: q.marks ?? 1,
  timePerQuestion: q.timePerQuestion ?? 30,
});

const hasContent = (o: FormOption) => !!(o.text.trim() || o.image);

// options are kept in A-D order up to the last filled one, so the stored
// correctIndex always points at the same letter the admin picked
const usedOptions = (q: FormQuestion) => {
  let last = -1;
  q.options.forEach((o, i) => hasContent(o) && (last = i));
  return q.options.slice(0, last + 1);
};

export const validateQuestions = (questions: FormQuestion[]): string | null => {
  if (questions.length === 0) return "Add at least one question";
  for (let i = 0; i < questions.length; i++) {
    const q = questions[i];
    const n = `Question ${i + 1}`;
    if (!q.questionText.trim() && !q.image)
      return `${n}: add question text or an image`;
    const used = usedOptions(q);
    if (used.length < 2) return `${n}: at least Option A and Option B are required`;
    const gap = used.findIndex((o) => !hasContent(o));
    if (gap !== -1)
      return `${n}: Option ${ANSWER_LETTERS[gap]} is empty — fill it or remove the later options`;
    if (ANSWER_LETTERS.indexOf(q.correctAnswer as any) >= used.length)
      return `${n}: correct answer "${q.correctAnswer}" needs its option filled in`;
  }
  return null;
};

export const toPayloadQuestions = (questions: FormQuestion[]) =>
  questions.map((q) => {
    const used = usedOptions(q);
    return {
      questionText: q.questionText.trim(),
      image: q.image,
      options: used.map((o) => o.text.trim()),
      optionImages: used.map((o) => o.image),
      correctIndex: ANSWER_LETTERS.indexOf(q.correctAnswer as any),
      explanation: q.explanation.trim() || undefined,
      marks: Number(q.marks) || 1,
      timePerQuestion: Number(q.timePerQuestion) || 30,
    };
  });

const uploadQuizImage = async (file: File): Promise<string> => {
  const form = new FormData();
  form.append("image", file);
  const csrfToken = await getCsrfToken();
  const res = await fetch(
    `${process.env.NEXT_PUBLIC_SERVER_URI}/upload-quiz-image`,
    {
      method: "POST",
      body: form,
      credentials: "include",
      headers: { "X-CSRF-Token": csrfToken },
    },
  );
  const data = await res.json().catch(() => ({}));
  if (res.status === 403 && data?.code === "CSRF_TOKEN_REJECTED") {
    clearCsrfToken();
  }
  if (!res.ok || !data?.url)
    throw new Error(data?.message || `Image upload failed (${res.status})`);
  return data.url;
};

// pick/preview/remove one image; uploads immediately and reports the hosted url
const ImageSlot = ({
  value,
  onChange,
  small,
}: {
  value: string;
  onChange: (url: string) => void;
  small?: boolean;
}) => {
  const [uploading, setUploading] = useState(false);

  const pick = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    setUploading(true);
    try {
      onChange(await uploadQuizImage(file));
    } catch (err: any) {
      toast.error(err?.message || "Image upload failed");
    } finally {
      setUploading(false);
    }
  };

  if (value)
    return (
      <div className="relative inline-block mt-2">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={value}
          alt=""
          className={`${small ? "max-h-[90px]" : "max-h-[180px]"} rounded border border-surface-200 dark:border-surface-700 bg-white`}
        />
        <button
          type="button"
          onClick={() => onChange("")}
          title="Remove image"
          className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-[3px]"
        >
          <FiX size={12} />
        </button>
      </div>
    );

  return (
    <label
      className={`inline-flex items-center gap-1 mt-2 text-[13px] cursor-pointer ${
        uploading ? "text-surface-400" : "text-brand-600"
      }`}
    >
      <FiImage size={14} />
      {uploading ? "Uploading…" : small ? "Image" : "Add image"}
      <input
        type="file"
        accept="image/*"
        className="hidden"
        disabled={uploading}
        onChange={(e) => {
          pick(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </label>
  );
};

const iconBtn =
  "p-1.5 rounded border border-surface-200 dark:border-surface-700 text-black dark:text-white disabled:opacity-30";

// question list editor shared by Create and Edit quiz: insert anywhere,
// reorder, and attach images to the question and to each option
const QuestionsEditor = ({
  questions,
  setQuestions,
}: {
  questions: FormQuestion[];
  setQuestions: React.Dispatch<React.SetStateAction<FormQuestion[]>>;
}) => {
  const update = (index: number, patch: Partial<FormQuestion>) =>
    setQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, ...patch } : q)),
    );

  const updateOption = (index: number, opt: number, patch: Partial<FormOption>) =>
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === index
          ? {
              ...q,
              options: q.options.map((o, j) => (j === opt ? { ...o, ...patch } : o)),
            }
          : q,
      ),
    );

  const insertAt = (index: number) =>
    setQuestions((prev) => [
      ...prev.slice(0, index),
      emptyQuestion(),
      ...prev.slice(index),
    ]);

  const move = (index: number, dir: -1 | 1) =>
    setQuestions((prev) => {
      const to = index + dir;
      if (to < 0 || to >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[to]] = [next[to], next[index]];
      return next;
    });

  const remove = (index: number) =>
    setQuestions((prev) =>
      prev.length > 1 ? prev.filter((_, i) => i !== index) : prev,
    );

  return (
    <div className="pt-6">
      <div className="flex items-center justify-between mb-3">
        <h2 className="text-[20px] font-Poppins font-semibold text-black dark:text-white">
          Questions ({questions.length})
        </h2>
        <button
          type="button"
          onClick={() => insertAt(0)}
          className="text-[13px] text-brand-600"
        >
          + Add at top
        </button>
      </div>

      {questions.map((q, index) => (
        <div
          key={q.key}
          className="border border-surface-200 dark:border-surface-700 rounded-lg p-4 mb-4"
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <p className="font-semibold text-black dark:text-white">
              Question {index + 1}
            </p>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                title="Move up"
                disabled={index === 0}
                onClick={() => move(index, -1)}
                className={iconBtn}
              >
                <FiArrowUp size={14} />
              </button>
              <button
                type="button"
                title="Move down"
                disabled={index === questions.length - 1}
                onClick={() => move(index, 1)}
                className={iconBtn}
              >
                <FiArrowDown size={14} />
              </button>
              <button
                type="button"
                title="Remove question"
                disabled={questions.length === 1}
                onClick={() => remove(index)}
                className="p-1.5 rounded bg-red-500 text-white disabled:opacity-30"
              >
                <FiTrash2 size={14} />
              </button>
            </div>
          </div>

          <label className={`${styles.label}`}>Question text *</label>
          <textarea
            rows={2}
            className={`${styles.input} !h-auto py-2`}
            value={q.questionText}
            onChange={(e) => update(index, { questionText: e.target.value })}
          />
          <ImageSlot value={q.image} onChange={(url) => update(index, { image: url })} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
            {ANSWER_LETTERS.map((letter, oi) => (
              <div key={letter}>
                <label className={`${styles.label} !text-[14px]`}>
                  Option {letter}
                  {oi < 2 ? " *" : ""}
                </label>
                <input
                  className={`${styles.input}`}
                  value={q.options[oi].text}
                  placeholder={q.options[oi].image ? "(image only)" : ""}
                  onChange={(e) => updateOption(index, oi, { text: e.target.value })}
                />
                <ImageSlot
                  small
                  value={q.options[oi].image}
                  onChange={(url) => updateOption(index, oi, { image: url })}
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 mt-3">
            <div>
              <label className={`${styles.label} !text-[14px]`}>Correct Answer *</label>
              <select
                className={`${styles.input}`}
                value={q.correctAnswer}
                onChange={(e) => update(index, { correctAnswer: e.target.value })}
              >
                {ANSWER_LETTERS.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className={`${styles.label} !text-[14px]`}>Marks</label>
              <input
                type="number"
                min={1}
                className={`${styles.input}`}
                value={q.marks}
                onChange={(e) => update(index, { marks: Number(e.target.value) })}
              />
            </div>
            <div>
              <label className={`${styles.label} !text-[14px]`}>Time (sec)</label>
              <input
                type="number"
                min={0}
                className={`${styles.input}`}
                value={q.timePerQuestion}
                onChange={(e) =>
                  update(index, { timePerQuestion: Number(e.target.value) })
                }
              />
            </div>
            <div>
              <label className={`${styles.label} !text-[14px]`}>Explanation</label>
              <input
                className={`${styles.input}`}
                value={q.explanation}
                onChange={(e) => update(index, { explanation: e.target.value })}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={() => insertAt(index + 1)}
            className="inline-flex items-center gap-1 mt-4 text-[13px] text-brand-600"
          >
            <FiPlus size={14} /> Insert question below
          </button>
        </div>
      ))}

      <button
        type="button"
        onClick={() => insertAt(questions.length)}
        className="bg-brand-600 text-white px-4 py-2 rounded text-[14px] font-Poppins"
      >
        + Add Question
      </button>
    </div>
  );
};

export default QuestionsEditor;
