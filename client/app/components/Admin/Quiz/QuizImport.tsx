"use client";
import React, { FC, useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";
import { styles } from "@/app/styles/style";
import { useQuizCategories } from "./quizCategories";
import {
  useBulkImportQuizMutation,
  useLazyDownloadQuizTemplateQuery,
} from "@/redux/features/quiz/quizzesApi";

type Props = {};

const QuizImport: FC<Props> = () => {
  const categories = useQuizCategories();
  const [triggerDownload, { isFetching: isDownloading }] =
    useLazyDownloadQuizTemplateQuery();
  const [bulkImport, { isLoading, isSuccess, error }] =
    useBulkImportQuizMutation();
  const [fileName, setFileName] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const handleDownloadTemplate = async () => {
    try {
      const blob = await triggerDownload().unwrap();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "quiz_import_template.xlsx";
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(url);
      toast.success("Template downloaded.");
    } catch (err: any) {
      toast.error(err?.data?.message || "Could not download template");
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (!selected) return;
    if (
      !selected.name.endsWith(".xlsx") &&
      !selected.name.endsWith(".xls")
    ) {
      toast.error("Upload an Excel (.xlsx) file.");
      return;
    }
    setFile(selected);
    setFileName(selected.name);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) {
      toast.error("Select the Excel file to import.");
      return;
    }
    const formData = new FormData();
    formData.append("file", file);
    await bulkImport(formData);
  };

  useEffect(() => {
    if (isSuccess) {
      toast.success("Quizzes imported.");
      setFile(null);
      setFileName("");
      if (fileRef.current) fileRef.current.value = "";
    }
    if (error) {
      const err = error as any;
      const msg = err?.data?.message || "Import failed";
      // backend returns newline-separated validation errors — show them in one toast
      toast.error(msg.split("\n").slice(0, 6).join(" · "));
    }
  }, [isSuccess, error]);

  return (
    <div className="w-full max-w-3xl mx-auto p-6">
      <h1 className={`${styles.heading3}`}>Bulk quiz import (Excel)</h1>
<p className="pb-5 text-[15px] text-black dark:text-white">
          Download the template, fill it with your questions (rows with the same
          Quiz Title become one quiz), then upload it back. Mark{" "}
          <b>Is Premium</b> = <b>TRUE</b> to publish a quiz as paid, and{" "}
          <b>Negative Marking</b> = <b>TRUE</b> to deduct marks for wrong answers.
        </p>

      <div className="border border-surface-200 dark:border-surface-700 rounded-lg p-5 mb-6">
        <h2 className="text-[18px] font-Poppins font-semibold mb-2 text-black dark:text-white">
          Step 1 — Download template
        </h2>
        <p className="text-[14px] text-surface-500 mb-3">
          The template has two sheets: <b>Quiz Import</b> (fill this one) and{" "}
          <b>Instructions</b> (field reference). Dropdowns for difficulty,
          premium and correct answer are pre-configured.
        </p>
        <button
          onClick={handleDownloadTemplate}
          disabled={isDownloading}
          className="bg-brand-600 text-white px-5 py-2.5 rounded text-[14px] font-Poppins disabled:opacity-50"
        >
          {isDownloading ? "Preparing…" : "Download Excel Template"}
        </button>
      </div>

      <div className="border border-surface-200 dark:border-surface-700 rounded-lg p-5">
        <h2 className="text-[18px] font-Poppins font-semibold mb-2 text-black dark:text-white">
          Step 2 — Upload filled template
        </h2>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className={`${styles.label}`}>Excel file (.xlsx) *</label>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              onChange={handleFileChange}
              className="w-full text-black dark:text-white bg-transparent border rounded p-2 outline-none mt-[10px] font-Poppins file:mr-4 file:py-2 file:px-4 file:rounded file:border-0 file:bg-brand-600 file:text-white"
            />
            {fileName && (
              <p className="text-[13px] text-green-600 mt-1">Selected: {fileName}</p>
            )}
          </div>
          <input
            type="submit"
            value={isLoading ? "Importing…" : "Import Quizzes"}
            disabled={!file || isLoading}
            className={`${styles.button} cursor-pointer disabled:opacity-40`}
          />
        </form>
      </div>

      <div className="mt-6 text-[13px] text-surface-500 space-y-1">
        <p>Columns: Quiz Title, Description, Category, Exam Type, Difficulty, Duration (min), Is Premium, Negative Marking, Question Text, Option A-D, Correct Answer (A/B/C/D), Explanation, Marks, Time per Question (sec), Unit (optional, must exist under Quiz Categories).</p>
        <p>Category must be one of: {categories.join(", ")} (managed under Quiz Categories).</p>
        <p>Minimum: 2 options (A and B) and one correct answer per question.</p>
      </div>
    </div>
  );
};

export default QuizImport;