"use client";
import React, { useEffect, useState } from "react";
import { AiOutlineDelete } from "react-icons/ai";
import { FiEdit2 } from "react-icons/fi";
import {
  useDeleteQuizMutation,
  useEditQuizMutation,
  useGetAdminQuizzesQuery,
} from "@/redux/features/quiz/quizzesApi";
import Loader from "../../Loader/Loader";
import { format } from "timeago.js";
import { toast } from "react-hot-toast";
import Link from "next/link";
import Modal from "../../ui/Modal";
import MockResults from "./MockResults";

const AdminQuizzes = () => {
  const [open, setOpen] = useState(false);
  const [quizId, setQuizId] = useState("");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [resultsQuiz, setResultsQuiz] = useState<{ id: string; title: string } | null>(null);
  const PER_PAGE = 15;

  const { isLoading, data } = useGetAdminQuizzesQuery(
    undefined,
    { refetchOnMountOrArgChange: true },
  );
  const [deleteQuiz, { isSuccess, error }] = useDeleteQuizMutation({});
  const [editQuiz, { isSuccess: editSuccess }] = useEditQuizMutation({});

  const rawRows: any[] = [];
  data?.quizzes?.forEach((item: any) => {
    rawRows.push({
      id: item._id,
      title: item.title,
      category: item.category,
      unit: item.unit || "",
      type: item.type || "Quiz",
      mock_date: item.mockDate || "",
      difficulty: item.difficulty,
      questions: item.questionCount ?? item.questions?.length ?? 0,
      duration: item.durationMinutes,
      totalMarks: item.totalMarks,
      is_premium: item.isPremium,
      is_active: item.isActive,
      created_at: format(item.createdAt),
    });
  });

  useEffect(() => {
    if (isSuccess) {
      setOpen(false);
      toast.success("Quiz deleted.");
    }
    if (editSuccess) {
      toast.success("Quiz updated.");
    }
    if (error) {
      if ("data" in error) {
        toast.error((error as any).data.message);
      }
    }
  }, [isSuccess, error, editSuccess]);

  const filtered = rawRows.filter(
    (r) =>
      r.title?.toLowerCase().includes(search.toLowerCase()) ||
      r.category?.toLowerCase().includes(search.toLowerCase()),
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PER_PAGE));
  const rows = filtered.slice((page - 1) * PER_PAGE, page * PER_PAGE);

  const handleDelete = async () => {
    await deleteQuiz(quizId);
  };

  const togglePremium = async (row: any) => {
    await editQuiz({
      id: row.id,
      data: { isPremium: !row.is_premium },
    });
  };

  const toggleActive = async (row: any) => {
    await editQuiz({
      id: row.id,
      data: { isActive: !row.is_active },
    });
  };

  if (isLoading) return <Loader />;

  return (
    <div className="mt-[120px]">
      <div className="mx-auto max-w-[1400px] p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
          <h1 className="text-[22px] font-Poppins font-semibold text-black dark:text-white">
            Quizzes
          </h1>
          <div className="flex gap-3">
            <Link
              href="/admin/create-quiz"
              className="px-4 py-2 rounded-xl text-[14px] font-Poppins font-medium text-white bg-brand-600 hover:bg-brand-700 transition-colors"
            >
              + Create Quiz
            </Link>
            <Link
              href="/admin/bulk-import-quiz"
              className="px-4 py-2 rounded-xl text-[14px] font-Poppins font-medium text-white bg-accent-600 hover:bg-accent-700 transition-colors"
            >
              Excel Import
            </Link>
          </div>
        </div>

        <div className="rounded-2xl bg-white dark:bg-surface-900 ring-1 ring-surface-100 dark:ring-surface-800 shadow-soft dark:shadow-none overflow-hidden">
          <div className="p-4 border-b border-surface-100 dark:border-surface-800">
            <input
              type="text"
              placeholder="Search quizzes…"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-72 px-4 py-2.5 rounded-xl text-[14px] font-Poppins bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 dark:text-white text-navy focus:border-brand-500 outline-none transition-colors"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-surface-50 dark:bg-surface-800/40 border-b border-surface-100 dark:border-surface-800">
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Quiz title
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Category
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Type
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Difficulty
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Qns
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Mins
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Premium
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Active
                  </th>
                  <th className="text-left px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Created
                  </th>
                  <th className="text-center px-4 py-3 text-[12.5px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={10}
                      className="text-center py-12 text-surface-400 font-Poppins text-[14px]"
                    >
                      No quizzes found.
                    </td>
                  </tr>
                ) : (
                  rows.map((row) => (
                    <tr
                      key={row.id}
                      className="border-b border-surface-50 dark:border-surface-800/60 hover:bg-surface-50 dark:hover:bg-surface-800/30 transition-colors"
                    >
                      <td className="px-4 py-3 text-[13.5px] font-Poppins font-medium text-navy dark:text-white">
                        {row.title}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300">
                          {row.category}
                        </span>
                        {row.unit && (
                          <div className="mt-1 text-[11.5px] text-surface-500 whitespace-nowrap">
                            {row.unit}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${
                            row.type === "Quiz" || row.type === "Weekly"
                              ? "bg-brand-100 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300"
                              : row.type === "Exam" || row.type === "Course"
                                ? "bg-accent-100 text-accent-700 dark:bg-accent-950/40 dark:text-accent-300"
                                : "bg-surface-100 text-surface-700 dark:bg-surface-800 dark:text-surface-300"
                          }`}
                        >
                          {row.type}
                        </span>
                        {row.mock_date && (
                          <div className="mt-1 text-[11.5px] text-surface-500 whitespace-nowrap">
                            {row.mock_date}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${
                            row.difficulty === "hard"
                              ? "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                              : row.difficulty === "medium"
                                ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                                : "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300"
                          }`}
                        >
                          {row.difficulty}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[13.5px] font-Poppins text-surface-600 dark:text-surface-300">
                        {row.questions}
                      </td>
                      <td className="px-4 py-3 text-[13.5px] font-Poppins text-surface-600 dark:text-surface-300">
                        {row.duration}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold uppercase ${
                            row.is_premium
                              ? "bg-accent-100 text-accent-700 dark:bg-accent-950/50 dark:text-accent-300"
                              : "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                          }`}
                        >
                          {row.is_premium ? "PAID" : "FREE"}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold uppercase ${
                            row.is_active
                              ? "bg-green-100 text-green-700 dark:bg-green-950/40 dark:text-green-300"
                              : "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-300"
                          }`}
                        >
                          {row.is_active ? "Active" : "Hidden"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-[13.5px] font-Poppins text-surface-400">
                        {row.created_at}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-center gap-2">
                          {row.type === "Mock" && (
                            <button
                              type="button"
                              onClick={() => setResultsQuiz({ id: row.id, title: row.title })}
                              className="whitespace-nowrap rounded-lg px-2 py-1.5 text-sm font-medium text-brand-600 hover:bg-brand-50 dark:text-brand-400 dark:hover:bg-surface-800"
                              aria-label={`View results for ${row.title}`}
                            >
                              Results
                            </button>
                          )}
                          <Link
                            href={`/admin/edit-quiz/${row.id}`}
                            className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                            title="Edit quiz"
                          >
                            <FiEdit2
                              size={17}
                              className="text-brand-600 dark:text-brand-400"
                            />
                          </Link>
                          <button
                            onClick={() => {
                              setOpen(true);
                              setQuizId(row.id);
                            }}
                            className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                            title="Delete quiz"
                          >
                            <AiOutlineDelete
                              size={17}
                              className="text-red-500 dark:text-red-400"
                            />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between px-4 py-3 border-t border-surface-100 dark:border-surface-800">
            <span className="text-[13px] font-Poppins text-surface-400">
              {filtered.length} {filtered.length === 1 ? "quiz" : "quizzes"}
            </span>
            <div className="flex items-center gap-1">
              <button
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="px-3 py-1.5 rounded-lg text-[13px] font-Poppins font-medium text-surface-500 hover:bg-surface-100 dark:hover:bg-surface-800 disabled:opacity-40 transition-colors"
              >
                Previous
              </button>
              <span className="px-3 py-1.5 text-[13px] font-Poppins text-surface-500">
                {page}/{totalPages}
              </span>
              <button
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="px-3 py-1.5 rounded-lg text-[13px] font-Poppins font-medium text-surface-500 hover:bg-surface-100 dark:hover:bg-surface-800 disabled:opacity-40 transition-colors"
              >
                Next
              </button>
            </div>
          </div>

          <div className="flex flex-wrap gap-4 px-4 py-4 border-t border-surface-100 dark:border-surface-800">
            <label className="flex items-center gap-2 text-[13px] font-Poppins text-surface-600 dark:text-surface-300">
              Toggle
              <select
                className="px-3 py-1.5 rounded-lg border border-surface-200 dark:border-surface-700 bg-transparent text-navy dark:text-white dark:bg-surface-800 text-[13px] font-Poppins outline-none focus:border-brand-500 transition-colors"
                onChange={async (e) => {
                  const row = rawRows.find((r) => r.id === e.target.value);
                  if (row) await togglePremium(row);
                }}
                defaultValue=""
              >
                <option value="" disabled>
                  Premium (paid/free)
                </option>
                {rawRows.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-2 text-[13px] font-Poppins text-surface-600 dark:text-surface-300">
              Toggle
              <select
                className="px-3 py-1.5 rounded-lg border border-surface-200 dark:border-surface-700 bg-transparent text-navy dark:text-white dark:bg-surface-800 text-[13px] font-Poppins outline-none focus:border-brand-500 transition-colors"
                onChange={async (e) => {
                  const row = rawRows.find((r) => r.id === e.target.value);
                  if (row) await toggleActive(row);
                }}
                defaultValue=""
              >
                <option value="" disabled>
                  Active (show/hide)
                </option>
                {rawRows.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </div>

      {resultsQuiz && (
        <MockResults quiz={resultsQuiz} onClose={() => setResultsQuiz(null)} />
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Delete Quiz">
        <div>
          <p className="text-[14px] font-Poppins text-surface-600 dark:text-surface-300">
            Are you sure you want to delete this quiz? This action cannot be undone.
          </p>
          <div className="flex items-center justify-end gap-3 mt-6">
            <button
              onClick={() => setOpen(false)}
              className="px-5 py-2 rounded-xl text-[14px] font-Poppins font-medium bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 hover:bg-surface-200 dark:hover:bg-surface-700 transition-colors"
            >
              Cancel
            </button>
            <button
              onClick={handleDelete}
              className="px-5 py-2 rounded-xl text-[14px] font-Poppins font-medium text-white bg-red-600 hover:bg-red-700 transition-colors"
            >
              Delete
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
};

export default AdminQuizzes;
