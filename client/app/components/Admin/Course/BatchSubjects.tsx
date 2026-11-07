"use client";
import React, { FC } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { FiArrowDown, FiArrowUp, FiCheckSquare, FiSquare } from "react-icons/fi";
import { styles } from "@/app/styles/style";
import { Subject, useGetAdminSubjectsQuery } from "@/redux/features/subjects/subjectsApi";

type Props = {
  active: number;
  setActive: (active: number) => void;
  subjectIds: string[];
  setSubjectIds: (ids: string[]) => void;
  handleSubmit: () => void;
};

// step 4 of the batch wizard: tick the subjects this batch includes. The batch
// has one course-wise price (Course Information step). A student granted the batch gets every
// unit, chapter, video, note and live class of the ticked subjects. Videos are
// uploaded per subject on the Subjects page.
const BatchSubjects: FC<Props> = ({
  active,
  setActive,
  subjectIds,
  setSubjectIds,
  handleSubmit,
}) => {
  const { data, isLoading } = useGetAdminSubjectsQuery(undefined, { refetchOnMountOrArgChange: true });
  const all: Subject[] = data?.subjects ?? [];
  // ticked subjects first (in batch order), then the rest
  const ordered = [
    ...(subjectIds.map((id) => all.find((s) => s._id === id)).filter(Boolean) as Subject[]),
    ...all.filter((s) => !subjectIds.includes(s._id)),
  ];

  const toggle = (id: string) =>
    setSubjectIds(subjectIds.includes(id) ? subjectIds.filter((x) => x !== id) : [...subjectIds, id]);

  const move = (id: string, dir: -1 | 1) => {
    const i = subjectIds.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= subjectIds.length) return;
    const next = [...subjectIds];
    [next[i], next[j]] = [next[j], next[i]];
    setSubjectIds(next);
  };

  const next = () => {
    if (subjectIds.length === 0) return toast.error("Tick at least one subject for this batch");
    handleSubmit();
    setActive(active + 1);
  };

  return (
    <div className="w-[90%] m-auto mt-24 mb-12">
      <h2 className={styles.heading4}>Subjects in this batch</h2>
      <p className={`${styles.small} mt-1 mb-5`}>
        Tick the subjects this batch includes — a student who gets the batch gets all of them. The price is set
        once for the whole course in Course Information. Videos are uploaded inside each subject (Subject → Unit → Chapter → Videos) on the{" "}
        <Link href="/admin/subjects" className="text-brand-600 underline" target="_blank">
          Subjects page
        </Link>
        .
      </p>

      {isLoading ? (
        <p className={styles.small}>Loading…</p>
      ) : all.length === 0 ? (
        <p className={styles.small}>
          No subjects yet.{" "}
          <Link href="/admin/subjects" className="text-brand-600 underline" target="_blank">
            Create subjects first
          </Link>
          .
        </p>
      ) : (
        <div className="space-y-3">
          {ordered.map((s) => {
            const on = subjectIds.includes(s._id);
            const position = subjectIds.indexOf(s._id);
            return (
              <div
                key={s._id}
                className={`rounded-2xl border p-4 transition-colors ${
                  on ? "border-brand-500 bg-brand-50/50 dark:bg-brand-950/20" : "border-surface-200 dark:border-surface-700"
                }`}
              >
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => toggle(s._id)}
                    className="flex items-center gap-3 flex-1 min-w-0 text-left"
                    aria-pressed={on}
                  >
                    <span className={on ? "text-brand-600" : "text-surface-300"}>
                      {on ? <FiCheckSquare size={22} /> : <FiSquare size={22} />}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-Poppins font-semibold text-navy dark:text-white truncate">
                        {s.name}
                        {!s.isActive && <span className="ml-2 text-[11px] text-amber-600">hidden</span>}
                      </span>
                      <span className="block text-xs text-surface-400 font-Poppins">
                        {s.stats?.chapters ?? 0} chapters · {s.stats?.videos ?? 0} videos · {s.stats?.pdfs ?? 0} notes
                      </span>
                    </span>
                  </button>
                  {on && (
                    <div className="flex items-center gap-1">
                      <button type="button" aria-label="Move up" disabled={position === 0} onClick={() => move(s._id, -1)} className="p-1.5 disabled:opacity-30">
                        <FiArrowUp />
                      </button>
                      <button type="button" aria-label="Move down" disabled={position === subjectIds.length - 1} onClick={() => move(s._id, 1)} className="p-1.5 disabled:opacity-30">
                        <FiArrowDown />
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {subjectIds.length > 0 && (
        <p className={`${styles.small} mt-5`}>
          {subjectIds.length} subject{subjectIds.length === 1 ? "" : "s"} ticked
        </p>
      )}

      <div className="w-full flex items-center justify-between mt-10">
        <button type="button" className={styles["button-secondary"]} onClick={() => setActive(active - 1)}>
          Prev
        </button>
        <button type="button" className={styles.button} onClick={next}>
          Next
        </button>
      </div>
    </div>
  );
};

export default BatchSubjects;
