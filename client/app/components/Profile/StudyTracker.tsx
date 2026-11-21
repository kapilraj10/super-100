"use client";
import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FiEdit3, FiPause, FiPlay, FiSquare, FiWatch } from "react-icons/fi";
import {
  useGetMyStudySessionsQuery,
  useLogStudySessionMutation,
} from "@/redux/features/student/studentApi";

const TIMER_KEY = "super100:studyTimer";

// stopwatch state lives in localStorage so a refresh or closed tab keeps the time
type TimerState = {
  subject: string;
  sessionStartedAt: string; // ISO
  runningSince: number | null; // ms epoch while running
  accumulatedMs: number; // time banked before the current run
};

const loadTimer = (): TimerState | null => {
  try {
    const raw = localStorage.getItem(TIMER_KEY);
    return raw ? (JSON.parse(raw) as TimerState) : null;
  } catch {
    return null;
  }
};
const saveTimer = (t: TimerState | null) => {
  try {
    if (t) localStorage.setItem(TIMER_KEY, JSON.stringify(t));
    else localStorage.removeItem(TIMER_KEY);
  } catch {}
};

const elapsedMs = (t: TimerState, now: number) =>
  t.accumulatedMs + (t.runningSince ? now - t.runningSince : 0);

const clock = (ms: number) => {
  const s = Math.floor(ms / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(Math.floor(s / 3600))}:${pad(Math.floor((s % 3600) / 60))}:${pad(s % 60)}`;
};

const duration = (seconds: number) => {
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};

const isoDay = (daysAgo: number) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const dayLabel = (daysAgo: number) => {
  if (daysAgo === 0) return "Today";
  if (daysAgo === 1) return "Yesterday";
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" });
};

const errorOf = (err: any, fallback: string) => err?.data?.message || fallback;

const inputCls =
  "w-full h-10 px-3 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border border-surface-200 dark:border-surface-700 rounded-xl outline-none focus:border-brand-500 text-navy dark:text-white";

// "learn with Super100" stopwatch and "learn without Super100" manual entry (same as the app)
const StudyTracker = () => {
  const { data, refetch } = useGetMyStudySessionsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [logSession, { isLoading: saving }] = useLogStudySessionMutation();
  const sessions = data?.sessions ?? [];

  const [mode, setMode] = useState<"app" | "manual">("app");
  const [timer, setTimer] = useState<TimerState | null>(null);
  const [subject, setSubject] = useState("");
  const [now, setNow] = useState(() => Date.now());

  const [manual, setManual] = useState({ subject: "", daysAgo: 0, hours: "", minutes: "", note: "" });

  useEffect(() => {
    const saved = loadTimer();
    if (saved) {
      setTimer(saved);
      setSubject(saved.subject);
    }
  }, []);

  const running = !!timer?.runningSince;
  useEffect(() => {
    if (!running) return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(tick);
  }, [running]);

  const update = (next: TimerState | null) => {
    setTimer(next);
    saveTimer(next);
  };

  const start = () => {
    const t = Date.now();
    setNow(t);
    update({ subject, sessionStartedAt: new Date(t).toISOString(), runningSince: t, accumulatedMs: 0 });
  };
  const pause = () =>
    timer && update({ ...timer, runningSince: null, accumulatedMs: elapsedMs(timer, Date.now()) });
  const resume = () => {
    if (!timer) return;
    const t = Date.now();
    setNow(t);
    update({ ...timer, runningSince: t });
  };
  const discard = () => {
    if (window.confirm("Discard this session? The time will not be saved.")) update(null);
  };
  const finish = async () => {
    if (!timer) return;
    const seconds = Math.floor(elapsedMs(timer, Date.now()) / 1000);
    if (seconds < 60) return toast.error("Study at least 1 minute before saving.");
    try {
      await logSession({
        mode: "app",
        durationSeconds: seconds,
        subject: subject.trim(),
        startedAt: timer.sessionStartedAt,
      }).unwrap();
      toast.success(`Saved ${duration(seconds)} of study.`);
      update(null);
      setSubject("");
      refetch();
    } catch (err) {
      toast.error(errorOf(err, "Could not save the session"));
    }
  };

  const saveManual = async (e: React.FormEvent) => {
    e.preventDefault();
    const seconds = (Number(manual.hours) || 0) * 3600 + (Number(manual.minutes) || 0) * 60;
    if (seconds < 60) return toast.error("Enter at least 1 minute.");
    try {
      await logSession({
        mode: "manual",
        durationSeconds: seconds,
        subject: manual.subject.trim(),
        note: manual.note.trim(),
        date: isoDay(manual.daysAgo),
      }).unwrap();
      toast.success(`Saved ${duration(seconds)} of study.`);
      setManual({ subject: "", daysAgo: 0, hours: "", minutes: "", note: "" });
      refetch();
    } catch (err) {
      toast.error(errorOf(err, "Could not save the session"));
    }
  };

  const today = isoDay(0);
  const weekStart = isoDay(6);
  const dayOf = (s: { date: string }) => String(s.date).slice(0, 10);
  const todaySeconds = sessions.filter((s) => dayOf(s) === today).reduce((a, s) => a + s.durationSeconds, 0);
  const weekSeconds = sessions.filter((s) => dayOf(s) >= weekStart).reduce((a, s) => a + s.durationSeconds, 0);

  return (
    <div>
      <h1 className="text-2xl font-bold font-Poppins text-navy dark:text-white mb-4">
        Study tracker
      </h1>

      <div className="grid grid-cols-2 gap-3 mb-5">
        {[
          ["Today", todaySeconds],
          ["Last 7 days", weekSeconds],
        ].map(([label, secs]) => (
          <div key={label as string} className="rounded-2xl border border-surface-100 dark:border-surface-800 p-4">
            <p className="text-[12px] font-Poppins text-surface-400">{label}</p>
            <p className="text-xl font-bold font-Poppins text-navy dark:text-white">
              {duration(secs as number)}
            </p>
          </div>
        ))}
      </div>

      <div className="flex sm:inline-flex w-full sm:w-auto gap-1 p-1 rounded-xl bg-surface-100 dark:bg-surface-800 mb-4">
        {([
          ["app", "Learn with Super100", <FiWatch key="w" size={14} />],
          ["manual", "Learn without Super100", <FiEdit3 key="e" size={14} />],
        ] as const).map(([value, label, icon]) => (
          <button
            key={value}
            onClick={() => setMode(value)}
            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-2 sm:px-4 min-h-9 py-1.5 rounded-lg font-Poppins text-[12px] sm:text-[13px] text-center ${
              mode === value
                ? "bg-white dark:bg-surface-900 text-brand-700 dark:text-brand-400 font-semibold shadow-sm"
                : "text-surface-500"
            }`}
          >
            {icon} {label}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-5 mb-6">
        {mode === "app" ? (
          <div className="text-center">
            <p className="text-5xl font-bold font-Poppins tabular-nums text-navy dark:text-white my-4">
              {clock(timer ? elapsedMs(timer, now) : 0)}
            </p>
            <input
              className={`${inputCls} max-w-sm mx-auto text-center`}
              placeholder="Subject (optional), e.g. Physics"
              value={subject}
              onChange={(e) => {
                setSubject(e.target.value);
                if (timer) update({ ...timer, subject: e.target.value });
              }}
            />
            <div className="flex flex-wrap justify-center gap-2 mt-4">
              {!timer ? (
                <button onClick={start} className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl bg-brand-600 text-white font-Poppins text-sm">
                  <FiPlay size={15} /> Start
                </button>
              ) : (
                <>
                  {running ? (
                    <button onClick={pause} className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl border border-surface-200 dark:border-surface-700 font-Poppins text-sm text-navy dark:text-white">
                      <FiPause size={15} /> Pause
                    </button>
                  ) : (
                    <button onClick={resume} className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl border border-surface-200 dark:border-surface-700 font-Poppins text-sm text-navy dark:text-white">
                      <FiPlay size={15} /> Resume
                    </button>
                  )}
                  <button onClick={finish} disabled={saving} className="inline-flex items-center gap-1.5 px-5 h-10 rounded-xl bg-brand-600 text-white font-Poppins text-sm disabled:opacity-50">
                    <FiSquare size={14} /> {saving ? "Saving…" : "Finish & save"}
                  </button>
                  <button onClick={discard} className="px-4 h-10 rounded-xl font-Poppins text-sm text-red-500">
                    Discard
                  </button>
                </>
              )}
            </div>
            <p className="text-[12px] text-surface-400 font-Poppins mt-3">
              The timer keeps running even if you refresh or close this page.
            </p>
          </div>
        ) : (
          <form onSubmit={saveManual} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              className={inputCls}
              placeholder="Subject (optional)"
              value={manual.subject}
              onChange={(e) => setManual({ ...manual, subject: e.target.value })}
            />
            <select
              className={inputCls}
              value={manual.daysAgo}
              onChange={(e) => setManual({ ...manual, daysAgo: Number(e.target.value) })}
            >
              {Array.from({ length: 7 }, (_, i) => (
                <option key={i} value={i}>
                  {dayLabel(i)}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                max={16}
                className={inputCls}
                placeholder="Hours"
                value={manual.hours}
                onChange={(e) => setManual({ ...manual, hours: e.target.value })}
              />
              <input
                type="number"
                min={0}
                max={59}
                className={inputCls}
                placeholder="Minutes"
                value={manual.minutes}
                onChange={(e) => setManual({ ...manual, minutes: e.target.value })}
              />
            </div>
            <input
              className={inputCls}
              placeholder="Note (optional)"
              value={manual.note}
              onChange={(e) => setManual({ ...manual, note: e.target.value })}
            />
            <button
              type="submit"
              disabled={saving}
              className="sm:col-span-2 h-10 rounded-xl bg-brand-600 text-white font-Poppins text-sm disabled:opacity-50"
            >
              {saving ? "Saving…" : "Save study time"}
            </button>
          </form>
        )}
      </div>

      <h2 className="font-Poppins font-semibold text-navy dark:text-white mb-3">Recent sessions</h2>
      {sessions.length === 0 ? (
        <p className="text-sm text-surface-400 font-Poppins">No study sessions yet.</p>
      ) : (
        <div className="space-y-2">
          {sessions.slice(0, 30).map((s) => (
            <div key={s._id} className="flex items-center gap-3 rounded-xl border border-surface-100 dark:border-surface-800 px-4 py-3">
              {s.mode === "app" ? (
                <FiWatch className="text-brand-600 shrink-0" />
              ) : (
                <FiEdit3 className="text-surface-400 shrink-0" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-Poppins font-medium text-navy dark:text-white truncate">
                  {s.subject || "Study"}
                </p>
                <p className="text-[12px] font-Poppins text-surface-400 truncate">
                  {new Date(s.date).toLocaleDateString()}
                  {s.note ? ` · ${s.note}` : ""}
                </p>
              </div>
              <span className="text-sm font-Poppins font-semibold text-navy dark:text-white">
                {duration(s.durationSeconds)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default StudyTracker;
