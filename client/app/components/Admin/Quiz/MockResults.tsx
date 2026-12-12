"use client";

import { useState } from "react";
import { useGetAdminMockResultsQuery } from "@/redux/features/quiz/quizzesApi";
import Modal from "../../ui/Modal";

const buttonClass = "rounded-lg px-3 py-2 font-medium text-brand-600 hover:bg-brand-50 disabled:opacity-40 dark:text-brand-400 dark:hover:bg-surface-800";

export default function MockResults({
  quiz,
  onClose,
}: {
  quiz: { id: string; title: string };
  onClose: () => void;
}) {
  const [page, setPage] = useState(1);
  const { currentData, isFetching, isError, refetch } =
    useGetAdminMockResultsQuery({ id: quiz.id, page });

  return (
    <Modal open onClose={onClose} title={`${quiz.title} results`} maxWidth="xl">
      <div className="space-y-4 text-sm text-surface-700 dark:text-surface-300">
        {isError ? (
          <div role="alert" className="flex items-center justify-between gap-3">
            <p>Couldn’t load scores.</p>
            <button type="button" className={buttonClass} onClick={() => refetch()}>Retry</button>
          </div>
        ) : !currentData ? (
          <p role="status">Loading scores…</p>
        ) : currentData.total === 0 ? (
          <p>No student submissions yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="border-b border-surface-200 dark:border-surface-700">
                <tr>
                  <th scope="col" className="py-2 pr-4">Student</th>
                  <th scope="col" className="whitespace-nowrap py-2 pr-4">Score</th>
                  <th scope="col" className="py-2">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-100 dark:divide-surface-800">
                {currentData.results.map((result) => (
                  <tr key={result._id}>
                    <td className="py-2 pr-4">
                      <div className="font-medium text-navy dark:text-white">{result.student.name}</div>
                      <div className="break-all text-xs text-surface-500 dark:text-surface-400">{result.student.email}</div>
                    </td>
                    <td className="whitespace-nowrap py-2 pr-4 tabular-nums">
                      {result.score} / {result.totalMarks}
                      <div className="text-xs text-surface-500 dark:text-surface-400">{result.percentage}%</div>
                    </td>
                    <td className="whitespace-nowrap py-2">
                      {result.submittedAt ? new Date(result.submittedAt).toLocaleString() : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-surface-100 pt-3 dark:border-surface-800">
          <span>{currentData ? `${currentData.total} submissions` : `Page ${page}`}</span>
          <div className="flex items-center gap-2">
            {page > 1 && (
              <button type="button" className={buttonClass} disabled={isFetching} onClick={() => setPage(page - 1)}>
                Previous
              </button>
            )}
            {!!currentData && page < currentData.totalPages && (
              <button type="button" className={buttonClass} disabled={isFetching} onClick={() => setPage(page + 1)}>
                Next
              </button>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
}
