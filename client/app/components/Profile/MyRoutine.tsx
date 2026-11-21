"use client";
import React, { useMemo, useState } from "react";
import { FiCalendar, FiClock, FiDownload, FiUser } from "react-icons/fi";
import { useGetMyRoutinesQuery, Routine } from "@/redux/features/student/studentApi";
import EmptyState from "../ui/EmptyState";

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// "14:30" -> "2:30 PM"
const to12h = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  if (!Number.isFinite(h)) return t;
  return `${((h + 11) % 12) + 1}:${String(m || 0).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
};

// class timetable / suggested study routine published by the admin (same as the app)
const MyRoutine = () => {
  const { data, isLoading } = useGetMyRoutinesQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [type, setType] = useState<"class" | "study">("class");
  const today = new Date().getDay();
  const [day, setDay] = useState(today);

  const routine = useMemo(
    () => (data?.routines ?? []).find((r: Routine) => r.type === type) ?? null,
    [data, type],
  );
  const entries = (routine?.entries ?? [])
    .filter((e) => e.day === day)
    .sort((a, b) => a.startTime.localeCompare(b.startTime));

  return (
    <div>
      <h1 className="text-2xl font-bold font-Poppins text-navy dark:text-white mb-4">
        Routine
      </h1>

      <div className="inline-flex gap-1 p-1 rounded-xl bg-surface-100 dark:bg-surface-800 mb-5">
        {(["class", "study"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={`px-4 h-9 rounded-lg font-Poppins text-sm ${
              type === t
                ? "bg-white dark:bg-surface-900 text-brand-700 dark:text-brand-400 font-semibold shadow-sm"
                : "text-surface-500"
            }`}
          >
            {t === "class" ? "Class routine" : "Study routine"}
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-surface-400 font-Poppins">Loading…</p>
      ) : !routine ? (
        <EmptyState
          icon={<FiCalendar size={28} />}
          title="No routine yet"
          description="Your mentor hasn't published this routine yet. Check back soon."
        />
      ) : (
        <div className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
            <div>
              <h2 className="font-Poppins font-semibold text-navy dark:text-white">
                {routine.title}
              </h2>
              {routine.description && (
                <p className="text-sm text-surface-500 font-Poppins mt-1 whitespace-pre-wrap">
                  {routine.description}
                </p>
              )}
            </div>
            {routine.file?.url && (
              <a
                href={routine.file.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 px-3 h-9 rounded-xl border border-surface-200 dark:border-surface-700 text-sm font-Poppins text-brand-600"
              >
                <FiDownload size={14} />
                {routine.file.name || "Download routine"}
              </a>
            )}
          </div>

          {routine.entries.length > 0 && (
            <>
              <div className="flex gap-1.5 overflow-x-auto pb-2 mb-3">
                {DAYS.map((label, i) => {
                  const count = routine.entries.filter((e) => e.day === i).length;
                  return (
                    <button
                      key={label}
                      onClick={() => setDay(i)}
                      className={`shrink-0 px-3 py-2 rounded-xl font-Poppins text-[13px] border ${
                        day === i
                          ? "bg-brand-600 border-brand-600 text-white"
                          : "border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-300"
                      }`}
                    >
                      {label}
                      {i === today && <span className="ml-1 text-[10px]">•</span>}
                      <span className="block text-[10px] opacity-70">{count}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-[13px] font-Poppins text-surface-400 mb-2">
                {day === today ? "Today" : DAY_NAMES[day]}
              </p>
              {entries.length === 0 ? (
                <p className="text-sm text-surface-400 font-Poppins py-4">Nothing scheduled.</p>
              ) : (
                <div className="space-y-2">
                  {entries.map((e, i) => (
                    <div
                      key={i}
                      className="flex flex-col sm:flex-row items-start gap-1.5 sm:gap-4 rounded-xl border border-surface-100 dark:border-surface-800 p-3.5"
                    >
                      <div className="shrink-0 sm:w-[118px] text-[13px] font-Poppins text-brand-700 dark:text-brand-400 flex items-center gap-1.5">
                        <FiClock size={13} />
                        {to12h(e.startTime)} – {to12h(e.endTime)}
                      </div>
                      <div className="min-w-0">
                        <p className="font-Poppins font-medium text-navy dark:text-white">
                          {e.subject}
                        </p>
                        {e.teacher && (
                          <p className="text-[12px] text-surface-500 font-Poppins flex items-center gap-1">
                            <FiUser size={11} /> {e.teacher}
                          </p>
                        )}
                        {e.note && (
                          <p className="text-[12px] text-surface-400 font-Poppins">{e.note}</p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default MyRoutine;
