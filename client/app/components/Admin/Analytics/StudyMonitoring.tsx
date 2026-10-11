"use client";
import React, { useMemo, useState } from "react";
import { AiOutlineEye } from "react-icons/ai";
import { format } from "timeago.js";
import Loader from "../../Loader/Loader";
import Modal from "../../ui/Modal";
import UserStudyModal from "../Users/UserStudyModal";
import {
  useGetAllStudySessionsQuery,
  useGetStudyOverviewQuery,
  useGetUserStudyAnalyticsQuery,
} from "@/redux/features/analytics/analyticsApi";

// series colours — validated for colour-blind separation in light & dark
const SERIES = [
  { key: "videoSeconds", label: "Video lessons", color: "#208AEF" },
  { key: "quizSeconds", label: "MCQ practice", color: "#D9781F" },
  { key: "selfStudySeconds", label: "Self-study", color: "#1B7F4D" },
] as const;

const RANGES = [
  { value: "today", label: "Today" },
  { value: "7", label: "7 days" },
  { value: "30", label: "30 days" },
  { value: "all", label: "All time" },
];

type SortKey =
  | "totalSeconds"
  | "videoSeconds"
  | "quizSeconds"
  | "appSeconds"
  | "manualSeconds"
  | "activeDays";

const PER_PAGE = 15;

function formatDuration(seconds: number): string {
  const mins = Math.round((seconds ?? 0) / 60);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

function shortDate(dateKey: string): string {
  return new Date(`${dateKey}T00:00:00`).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

const card =
  "rounded-2xl bg-white dark:bg-surface-900 ring-1 ring-surface-100 dark:ring-surface-800 shadow-soft dark:shadow-none";
const th =
  "px-4 py-3 text-[12px] font-Poppins font-semibold uppercase tracking-wider text-surface-400 whitespace-nowrap";
const td = "px-4 py-3 text-[13.5px] font-Poppins whitespace-nowrap";

const Tile = ({ value, label, hint }: { value: string; label: string; hint?: string }) => (
  <div className={`${card} p-4`}>
    <p className="text-[12.5px] font-Poppins text-surface-500 dark:text-surface-400">{label}</p>
    <p className="text-[24px] font-Poppins font-semibold text-surface-900 dark:text-white mt-1">
      {value}
    </p>
    {hint ? <p className="text-[12px] font-Poppins text-surface-400 mt-0.5">{hint}</p> : null}
  </div>
);

const ModeBadge = ({ mode }: { mode: string }) => (
  <span
    className={`inline-block px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${
      mode === "app"
        ? "bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300"
        : "bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
    }`}
  >
    {mode === "app" ? "With Super100 (timer)" : "Without Super100 (manual)"}
  </span>
);

const DailyChart = ({ daily }: { daily: any[] }) => {
  const [hover, setHover] = useState<string | null>(null);
  const max = Math.max(1, ...daily.map((d) => d.totalSeconds));
  const focus = daily.find((d) => d.date === hover);

  if (daily.length === 0) {
    return (
      <p className="text-[13px] font-Poppins text-surface-400 py-10 text-center">
        No study recorded in this period.
      </p>
    );
  }

  return (
    <div>
      <div className="relative">
        <div className="flex items-end gap-1 h-44 border-b border-surface-200 dark:border-surface-700">
          {daily.map((d) => (
            <div
              key={d.date}
              className="flex-1 h-full flex flex-col justify-end items-stretch cursor-default min-w-[6px]"
              onMouseEnter={() => setHover(d.date)}
              onMouseLeave={() => setHover(null)}
            >
              <div
                className={`flex flex-col-reverse gap-[2px] transition-opacity ${
                  hover && hover !== d.date ? "opacity-40" : ""
                }`}
              >
                {SERIES.map((s) => {
                  const value = d[s.key] ?? 0;
                  if (value <= 0) return null;
                  return (
                    <div
                      key={s.key}
                      className="last:rounded-t-[4px]"
                      style={{
                        height: `${Math.max(2, (value / max) * 168)}px`,
                        backgroundColor: s.color,
                      }}
                    />
                  );
                })}
              </div>
            </div>
          ))}
        </div>
        {focus ? (
          <div className="absolute top-0 right-0 rounded-xl bg-white dark:bg-surface-800 ring-1 ring-surface-200 dark:ring-surface-700 shadow-soft px-3 py-2 text-[12.5px] font-Poppins min-w-[190px]">
            <p className="font-semibold text-surface-900 dark:text-white mb-1">
              {shortDate(focus.date)} · {focus.students} student{focus.students === 1 ? "" : "s"}
            </p>
            {SERIES.map((s) => (
              <p key={s.key} className="flex items-center justify-between gap-4 text-surface-600 dark:text-surface-300">
                <span className="flex items-center gap-1.5">
                  <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
                  {s.label}
                </span>
                <span className="font-medium text-surface-900 dark:text-white">
                  {formatDuration(focus[s.key] ?? 0)}
                </span>
              </p>
            ))}
            <p className="flex justify-between mt-1 pt-1 border-t border-surface-100 dark:border-surface-700 font-semibold text-surface-900 dark:text-white">
              <span>Total</span>
              <span>{formatDuration(focus.totalSeconds)}</span>
            </p>
          </div>
        ) : null}
      </div>
      <div className="flex justify-between mt-1.5 text-[11px] font-Poppins text-surface-400">
        <span>{shortDate(daily[0].date)}</span>
        <span>{shortDate(daily[daily.length - 1].date)}</span>
      </div>
      <div className="flex flex-wrap gap-4 mt-3">
        {SERIES.map((s) => (
          <span key={s.key} className="flex items-center gap-1.5 text-[12.5px] font-Poppins text-surface-600 dark:text-surface-300">
            <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ backgroundColor: s.color }} />
            {s.label} · {formatDuration(daily.reduce((sum, d) => sum + (d[s.key] ?? 0), 0))}
          </span>
        ))}
      </div>
    </div>
  );
};

const StudyMonitoring = () => {
  const [range, setRange] = useState("7");
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("totalSeconds");
  const [page, setPage] = useState(1);
  const [studyUserId, setStudyUserId] = useState<string | null>(null);
  const [sessionMode, setSessionMode] = useState("");
  const [sessionPage, setSessionPage] = useState(1);

  const { data, isLoading, isFetching } = useGetStudyOverviewQuery(range, {
    refetchOnMountOrArgChange: true,
  });
  const { data: sessionData, isFetching: sessionsLoading } = useGetAllStudySessionsQuery(
    { page: sessionPage, mode: sessionMode },
    { refetchOnMountOrArgChange: true },
  );
  const { data: studyData, isLoading: studyLoading } = useGetUserStudyAnalyticsQuery(
    studyUserId ?? "",
    { skip: !studyUserId },
  );

  const students: any[] = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list: any[] = data?.students ?? [];
    return list
      .filter((s) => !q || s.name?.toLowerCase().includes(q) || s.email?.toLowerCase().includes(q))
      .sort((a, b) => (b[sortKey] ?? 0) - (a[sortKey] ?? 0));
  }, [data, search, sortKey]);

  if (isLoading) return <Loader />;

  const summary = data?.summary ?? {};
  const pages = Math.max(1, Math.ceil(students.length / PER_PAGE));
  const rows = students.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const sessions: any[] = sessionData?.sessions ?? [];

  const SortHeader = ({ k, label }: { k: SortKey; label: string }) => (
    <th className={`${th} text-right`}>
      <button
        onClick={() => {
          setSortKey(k);
          setPage(1);
        }}
        className={`uppercase tracking-wider ${sortKey === k ? "text-brand-600 dark:text-brand-400" : "hover:text-surface-600"}`}
      >
        {label}
        {sortKey === k ? " ↓" : ""}
      </button>
    </th>
  );

  return (
    <div className="mt-[120px]">
      <div className="mx-auto max-w-[1400px] p-6 space-y-6">
        {/* header + range filter */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-Poppins font-semibold text-surface-900 dark:text-white">
              Study Monitoring
            </h1>
            <p className="text-[13.5px] font-Poppins text-surface-500 dark:text-surface-400">
              How long every student studies — videos, MCQs, and study time tracked with or without the app.
            </p>
          </div>
          <div className="inline-flex rounded-xl bg-surface-100 dark:bg-surface-800 p-1">
            {RANGES.map((r) => (
              <button
                key={r.value}
                onClick={() => {
                  setRange(r.value);
                  setPage(1);
                }}
                className={`px-4 py-1.5 rounded-lg text-[13px] font-Poppins font-medium transition-colors ${
                  range === r.value
                    ? "bg-white dark:bg-surface-900 text-brand-700 dark:text-brand-300 shadow-soft"
                    : "text-surface-500 hover:text-surface-800 dark:hover:text-surface-200"
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>

        {/* summary */}
        <div className={`grid grid-cols-2 lg:grid-cols-5 gap-4 ${isFetching ? "opacity-60" : ""}`}>
          <Tile
            label="Active students"
            value={`${summary.activeStudents ?? 0} / ${summary.totalStudents ?? 0}`}
            hint="studied at least once"
          />
          <Tile label="Total study time" value={formatDuration(summary.totalSeconds ?? 0)} />
          <Tile
            label="Avg per active student"
            value={formatDuration(summary.averageSecondsPerActiveStudent ?? 0)}
          />
          <Tile
            label="With Super100 (timer)"
            value={formatDuration(summary.appSeconds ?? 0)}
            hint="stopwatch sessions"
          />
          <Tile
            label="Without Super100"
            value={formatDuration(summary.manualSeconds ?? 0)}
            hint="added manually"
          />
        </div>

        {/* daily trend */}
        <div className={`${card} p-5`}>
          <p className="text-[15px] font-Poppins font-semibold text-surface-900 dark:text-white mb-4">
            Daily study time — all students{range === "all" ? " (last 30 days)" : ""}
          </p>
          <DailyChart daily={data?.daily ?? []} />
        </div>

        {/* per-student table */}
        <div className={`${card} overflow-hidden`}>
          <div className="p-4 border-b border-surface-100 dark:border-surface-800 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] font-Poppins font-semibold text-surface-900 dark:text-white">
              Students
            </p>
            <input
              type="text"
              placeholder="Search students..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              className="w-full sm:w-72 px-4 py-2.5 rounded-xl text-[14px] font-Poppins bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 dark:text-white text-surface-900 focus:border-brand-500 outline-none transition-colors"
            />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="bg-surface-50 dark:bg-surface-800/40 border-b border-surface-100 dark:border-surface-800">
                  <th className={`${th} text-left`}>Student</th>
                  <SortHeader k="totalSeconds" label="Total" />
                  <SortHeader k="videoSeconds" label="Video" />
                  <SortHeader k="quizSeconds" label="MCQ" />
                  <SortHeader k="appSeconds" label="With app" />
                  <SortHeader k="manualSeconds" label="Without app" />
                  <SortHeader k="activeDays" label="Active days" />
                  <th className={`${th} text-left`}>Last active</th>
                  <th className={`${th} text-center`}>Details</th>
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="text-center py-12 text-surface-400 font-Poppins text-[14px]">
                      No students found.
                    </td>
                  </tr>
                ) : (
                  rows.map((s) => (
                    <tr
                      key={s._id}
                      className="border-b border-surface-50 dark:border-surface-800/60 hover:bg-surface-50 dark:hover:bg-surface-800/30 transition-colors"
                    >
                      <td className={td}>
                        <p className="font-medium text-surface-900 dark:text-white">{s.name}</p>
                        <p className="text-[12px] text-surface-400">{s.email}</p>
                      </td>
                      <td className={`${td} text-right font-semibold ${s.totalSeconds > 0 ? "text-surface-900 dark:text-white" : "text-surface-300 dark:text-surface-600"}`}>
                        {formatDuration(s.totalSeconds)}
                      </td>
                      <td className={`${td} text-right text-surface-600 dark:text-surface-300`}>{formatDuration(s.videoSeconds)}</td>
                      <td className={`${td} text-right text-surface-600 dark:text-surface-300`}>{formatDuration(s.quizSeconds)}</td>
                      <td className={`${td} text-right text-surface-600 dark:text-surface-300`}>{formatDuration(s.appSeconds)}</td>
                      <td className={`${td} text-right text-surface-600 dark:text-surface-300`}>{formatDuration(s.manualSeconds)}</td>
                      <td className={`${td} text-right text-surface-600 dark:text-surface-300`}>{s.activeDays}</td>
                      <td className={`${td} text-surface-400`}>{s.lastActive ? shortDate(s.lastActive) : "Never"}</td>
                      <td className={`${td} text-center`}>
                        <button
                          onClick={() => setStudyUserId(s._id)}
                          className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 transition-colors"
                          title="View study details"
                        >
                          <AiOutlineEye size={17} className="text-brand-600 dark:text-brand-400" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between px-4 py-3 border-t border-surface-100 dark:border-surface-800">
            <span className="text-[13px] font-Poppins text-surface-400">
              {students.length} student{students.length === 1 ? "" : "s"} · page {page} of {pages}
            </span>
            <div className="flex gap-2">
              <button
                disabled={page <= 1}
                onClick={() => setPage(page - 1)}
                className="px-3 py-1.5 rounded-lg text-[13px] font-Poppins bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={page >= pages}
                onClick={() => setPage(page + 1)}
                className="px-3 py-1.5 rounded-lg text-[13px] font-Poppins bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>

        {/* session feed */}
        <div className={`${card} overflow-hidden`}>
          <div className="p-4 border-b border-surface-100 dark:border-surface-800 flex flex-wrap items-center justify-between gap-3">
            <p className="text-[15px] font-Poppins font-semibold text-surface-900 dark:text-white">
              Recent study sessions
            </p>
            <select
              value={sessionMode}
              onChange={(e) => {
                setSessionMode(e.target.value);
                setSessionPage(1);
              }}
              className="px-3 py-2 rounded-xl text-[13.5px] font-Poppins bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 dark:text-white text-surface-900 outline-none"
            >
              <option value="">All sessions</option>
              <option value="app">With Super100 (timer)</option>
              <option value="manual">Without Super100 (manual)</option>
            </select>
          </div>
          <div className={`overflow-x-auto ${sessionsLoading ? "opacity-60" : ""}`}>
            <table className="w-full">
              <thead>
                <tr className="bg-surface-50 dark:bg-surface-800/40 border-b border-surface-100 dark:border-surface-800">
                  <th className={`${th} text-left`}>Student</th>
                  <th className={`${th} text-left`}>Type</th>
                  <th className={`${th} text-left`}>Subject / note</th>
                  <th className={`${th} text-right`}>Duration</th>
                  <th className={`${th} text-left`}>Study date</th>
                  <th className={`${th} text-left`}>Logged</th>
                </tr>
              </thead>
              <tbody>
                {sessions.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-12 text-surface-400 font-Poppins text-[14px]">
                      No study sessions yet.
                    </td>
                  </tr>
                ) : (
                  sessions.map((s) => (
                    <tr key={s._id} className="border-b border-surface-50 dark:border-surface-800/60">
                      <td className={td}>
                        <button
                          onClick={() => setStudyUserId(s.userId)}
                          className="font-medium text-surface-900 dark:text-white hover:text-brand-600 text-left"
                        >
                          {s.userName}
                        </button>
                        <p className="text-[12px] text-surface-400">{s.userEmail}</p>
                      </td>
                      <td className={td}>
                        <ModeBadge mode={s.mode} />
                      </td>
                      <td className={`${td} text-surface-600 dark:text-surface-300 whitespace-normal max-w-[320px]`}>
                        {s.subject || <span className="text-surface-400">—</span>}
                        {s.note ? <p className="text-[12px] text-surface-400">{s.note}</p> : null}
                      </td>
                      <td className={`${td} text-right font-semibold text-surface-900 dark:text-white`}>
                        {formatDuration(s.durationSeconds)}
                      </td>
                      <td className={`${td} text-surface-500`}>{shortDate(s.date)}</td>
                      <td className={`${td} text-surface-400`}>{format(s.createdAt)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          <div className="flex items-center justify-between px-4 py-3 border-t border-surface-100 dark:border-surface-800">
            <span className="text-[13px] font-Poppins text-surface-400">
              {sessionData?.total ?? 0} sessions · page {sessionData?.page ?? 1} of {sessionData?.pages ?? 1}
            </span>
            <div className="flex gap-2">
              <button
                disabled={sessionPage <= 1}
                onClick={() => setSessionPage(sessionPage - 1)}
                className="px-3 py-1.5 rounded-lg text-[13px] font-Poppins bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 disabled:opacity-40"
              >
                Previous
              </button>
              <button
                disabled={sessionPage >= (sessionData?.pages ?? 1)}
                onClick={() => setSessionPage(sessionPage + 1)}
                className="px-3 py-1.5 rounded-lg text-[13px] font-Poppins bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        </div>
      </div>

      <Modal
        open={Boolean(studyUserId)}
        onClose={() => setStudyUserId(null)}
        title="Student Study Progress"
        maxWidth="lg"
      >
        {studyUserId ? (
          <UserStudyModal
            userId={studyUserId}
            data={studyData?.success ? studyData : undefined}
            isLoading={studyLoading}
          />
        ) : null}
      </Modal>
    </div>
  );
};

export default StudyMonitoring;
