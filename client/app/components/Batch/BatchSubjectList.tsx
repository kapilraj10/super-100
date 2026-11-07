"use client";
import React from "react";
import Link from "next/link";
import { FiBook, FiChevronRight, FiFileText, FiLayers, FiLock, FiVideo } from "react-icons/fi";
import { useGetBatchSubjectsQuery } from "@/redux/features/subjects/subjectsApi";

// subject cards of a batch with lock state (from the backend, per viewer)
const BatchSubjectList = ({ batchId }: { batchId: string }) => {
  const { data, isLoading } = useGetBatchSubjectsQuery(batchId, { refetchOnMountOrArgChange: true });
  if (isLoading) return <p className="text-sm text-surface-400 font-Poppins">Loading subjects…</p>;
  const subjects: any[] = data?.subjects ?? [];
  if (!subjects.length) return null;
  const access = data?.access;

  return (
    <div>
      {access?.expired && (
        <p className="mb-3 text-sm font-Poppins text-amber-700 bg-amber-50 dark:bg-amber-950/30 dark:text-amber-300 rounded-xl px-4 py-2">
          Your access to this batch expired on {new Date(access.expiresAt).toLocaleDateString()}. Renew it to continue.
        </p>
      )}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {subjects.map((s) => (
          <Link
            key={s._id}
            href={`/batch/${batchId}/subject/${s._id}`}
            className="group flex items-center gap-3 p-4 rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 hover:border-brand-300 transition-colors"
          >
            {s.thumbnail?.url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={s.thumbnail.url} alt="" className="w-11 h-11 rounded-xl object-cover shrink-0" />
            ) : (
              <span className="w-11 h-11 rounded-xl bg-brand-50 dark:bg-brand-950/40 text-brand-600 flex items-center justify-center shrink-0">
                <FiBook size={18} />
              </span>
            )}
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-semibold text-navy dark:text-white font-Poppins truncate">{s.name}</span>
              <span className="flex gap-3 mt-0.5 text-xs text-surface-400 font-Poppins">
                <span className="flex items-center gap-1"><FiLayers size={11} /> {s.stats?.chapters ?? 0}</span>
                <span className="flex items-center gap-1"><FiVideo size={11} /> {s.stats?.videos ?? 0}</span>
                <span className="flex items-center gap-1"><FiFileText size={11} /> {s.stats?.pdfs ?? 0}</span>
              </span>
            </span>
            {s.locked ? (
              <FiLock className="text-surface-400 shrink-0" aria-label="Locked" />
            ) : (
              <FiChevronRight className="text-surface-400 group-hover:text-brand-600 shrink-0" />
            )}
          </Link>
        ))}
      </div>
    </div>
  );
};

export default BatchSubjectList;
