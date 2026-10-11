"use client";
import React from "react";
import Loader from "../../Loader/Loader";

type Props = {
  userId: string;
  data: any;
  isLoading: boolean;
};

const TypeBadge = ({ type }: { type: string }) => {
  const colors: Record<string, string> = {
    Weekly: "bg-blue-100 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300",
    Course: "bg-purple-100 text-purple-700 dark:bg-purple-950/40 dark:text-purple-300",
    Mock: "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300",
  };
  return (
    <span
      className={`inline-block px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${
        colors[type] ?? colors.Mock
      }`}
    >
      {type}
    </span>
  );
};

const formatDuration = (seconds: number): string => {
  const mins = Math.round((seconds ?? 0) / 60);
  if (mins < 60) return `${mins}m`;
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
};

const SectionTitle = ({ children }: { children: React.ReactNode }) => (
  <p className="text-[13px] font-Poppins font-semibold uppercase tracking-wider text-surface-400 mb-2">
    {children}
  </p>
);

const StatCell = ({
  value,
  label,
}: {
  value: string | number;
  label: string;
}) => (
  <div className="flex-1 min-w-[90px] bg-surface-50 dark:bg-surface-800/60 rounded-xl px-3 py-2.5">
    <p className="text-[17px] font-Poppins font-semibold text-brand-600 dark:text-brand-400">
      {value}
    </p>
    <p className="text-[11px] font-Poppins text-surface-400 mt-0.5">{label}</p>
  </div>
);

const UserStudyModal = ({ userId, data, isLoading }: Props) => {
  if (isLoading || !data) {
    return (
      <div className="py-10">
        <Loader />
      </div>
    );
  }

  const { user, analytics } = data;
  const selfStudy = data.selfStudy ?? { appSeconds: 0, manualSeconds: 0, sessions: 0 };
  const sessions: any[] = data.sessions ?? [];
  const daily: any[] = analytics?.daily ?? [];
  const quizByType: any[] = analytics?.quizByType ?? [];
  const courseStudy: any[] = analytics?.courseStudy ?? [];
  const totals = analytics?.totals ?? {};

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[15px] font-Poppins font-semibold text-surface-900 dark:text-white">
          {user?.name}
        </p>
        <p className="text-[12.5px] font-Poppins text-surface-400">{user?.email}</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <StatCell
          value={`${totals.totalHours ?? 0}h`}
          label="Total study"
        />
        <StatCell
          value={`${totals.videoHours ?? 0}h`}
          label="Video"
        />
        <StatCell value={`${totals.quizHours ?? 0}h`} label="Quiz" />
        <StatCell value={formatDuration(selfStudy.appSeconds)} label="With Super100 (timer)" />
        <StatCell value={formatDuration(selfStudy.manualSeconds)} label="Without Super100" />
        <StatCell value={analytics?.streakDays ?? 0} label="Day streak" />
      </div>

      {daily.length > 0 ? (
        <div>
          <SectionTitle>Last 7 days</SectionTitle>
          <div className="overflow-x-auto rounded-xl ring-1 ring-surface-100 dark:ring-surface-800">
            <table className="w-full text-[12.5px] font-Poppins">
              <thead>
                <tr className="bg-surface-50 dark:bg-surface-800/60 text-surface-400">
                  <th className="text-left px-3 py-2 font-semibold">Day</th>
                  <th className="text-right px-3 py-2 font-semibold">Video</th>
                  <th className="text-right px-3 py-2 font-semibold">MCQ</th>
                  <th className="text-right px-3 py-2 font-semibold">Self-study</th>
                  <th className="text-right px-3 py-2 font-semibold">Total</th>
                </tr>
              </thead>
              <tbody>
                {[...daily].reverse().map((d) => {
                  const total =
                    d.totalSeconds ?? (d.videoSeconds ?? 0) + (d.quizSeconds ?? 0) + (d.selfStudySeconds ?? 0);
                  return (
                    <tr key={d.date} className="border-t border-surface-100 dark:border-surface-800 text-surface-600 dark:text-surface-300">
                      <td className="px-3 py-2">
                        {new Date(`${d.date}T00:00:00`).toLocaleDateString(undefined, {
                          weekday: "short",
                          month: "short",
                          day: "numeric",
                        })}
                      </td>
                      <td className="px-3 py-2 text-right">{formatDuration(d.videoSeconds ?? 0)}</td>
                      <td className="px-3 py-2 text-right">{formatDuration(d.quizSeconds ?? 0)}</td>
                      <td className="px-3 py-2 text-right">{formatDuration(d.selfStudySeconds ?? 0)}</td>
                      <td className={`px-3 py-2 text-right font-semibold ${total > 0 ? "text-surface-900 dark:text-white" : "text-surface-300 dark:text-surface-600"}`}>
                        {formatDuration(total)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}

      <div>
        <SectionTitle>Study sessions ({selfStudy.sessions ?? sessions.length})</SectionTitle>
        {sessions.length === 0 ? (
          <p className="text-[13px] font-Poppins text-surface-400">
            No stopwatch or manual study sessions yet.
          </p>
        ) : (
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {sessions.map((s) => (
              <div
                key={s._id}
                className="flex items-center justify-between gap-3 bg-surface-50 dark:bg-surface-800/60 rounded-xl px-3 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-Poppins font-medium text-surface-900 dark:text-white truncate">
                    {s.subject || (s.mode === "app" ? "Studied with Super100" : "Studied without Super100")}
                  </p>
                  <p className="text-[11.5px] font-Poppins text-surface-400 truncate">
                    {new Date(`${s.date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                    {" · "}
                    {s.mode === "app" ? "Timer" : "Added manually"}
                    {s.note ? ` · ${s.note}` : ""}
                  </p>
                </div>
                <span className="text-[13.5px] font-Poppins font-semibold text-brand-600 dark:text-brand-400 shrink-0">
                  {formatDuration(s.durationSeconds)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <p className="text-[13px] font-Poppins font-semibold uppercase tracking-wider text-surface-400 mb-2">
          Quiz performance
        </p>
        <p className="text-[13px] font-Poppins text-surface-600 dark:text-surface-300 mb-2">
          Average score: {analytics?.quiz?.averagePercentage ?? 0}% · Best:{" "}
          {analytics?.quiz?.bestPercentage ?? 0}% · Quizzes:{" "}
          {analytics?.counts?.quizzesTaken ?? 0}
        </p>
        {quizByType.length === 0 ? (
          <p className="text-[13px] font-Poppins text-surface-400">
            No completed quizzes yet.
          </p>
        ) : (
          <div className="space-y-2">
            {quizByType.map((row) => (
              <div
                key={row.type}
                className="flex items-center justify-between bg-surface-50 dark:bg-surface-800/60 rounded-xl px-3 py-2.5"
              >
                <TypeBadge type={row.type} />
                <div className="flex items-center gap-4">
                  <span className="text-[12.5px] font-Poppins text-surface-500 dark:text-surface-400">
                    {row.attempts} attempt{row.attempts === 1 ? "" : "s"}
                  </span>
                  <span className="text-[13px] font-Poppins font-medium text-surface-900 dark:text-white">
                    avg {row.averagePercentage}%
                  </span>
                  <span className="text-[13px] font-Poppins font-semibold text-brand-600 dark:text-brand-400">
                    best {row.bestPercentage}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <p className="text-[13px] font-Poppins font-semibold uppercase tracking-wider text-surface-400 mb-2">
          Course study (kati padyo)
        </p>
        {courseStudy.length === 0 ? (
          <p className="text-[13px] font-Poppins text-surface-400">
            Not studying any courses yet.
          </p>
        ) : (
          <div className="space-y-2">
            {courseStudy.map((course) => (
              <div
                key={course.courseId}
                className="bg-surface-50 dark:bg-surface-800/60 rounded-xl px-3 py-2.5 space-y-1.5"
              >
                <div className="flex items-center justify-between">
                  <span className="text-[13.5px] font-Poppins font-medium text-surface-900 dark:text-white">
                    {course.courseName}
                  </span>
                  <span className="text-[12.5px] font-Poppins text-surface-500 dark:text-surface-400">
                    {course.watchedHours}h watched
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <div className="h-2 flex-1 rounded-full bg-surface-200 dark:bg-surface-700 overflow-hidden mr-4">
                    <div
                      className="h-full rounded-full bg-brand-500"
                      style={{ width: `${course.percentage}%` }}
                    />
                  </div>
                  <span className="text-[12px] font-Poppins text-surface-500 dark:text-surface-400">
                    {course.lecturesCompleted}/{course.totalLectures} lectures (
                    {course.percentage}%)
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

export default UserStudyModal;