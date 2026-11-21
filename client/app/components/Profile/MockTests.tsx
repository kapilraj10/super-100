"use client";
import React, { useState } from "react";
import toast from "react-hot-toast";
import { FiTrash2 } from "react-icons/fi";
import {
  useAddMockTestMutation,
  useDeleteMockTestMutation,
  useGetMyMockTestsQuery,
} from "@/redux/features/student/studentApi";

const todayIso = () => {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const inputCls =
  "w-full h-10 px-3 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border border-surface-200 dark:border-surface-700 rounded-xl outline-none focus:border-brand-500 text-navy dark:text-white";

const errorOf = (err: any, fallback: string) => err?.data?.message || fallback;

// mock tests taken outside Super100, logged by hand (same as the app's Progress screen)
const MockTests = () => {
  const { data, refetch } = useGetMyMockTestsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [addTest, { isLoading: adding }] = useAddMockTestMutation();
  const [deleteTest] = useDeleteMockTestMutation();
  const tests = [...(data?.tests ?? [])].sort((a, b) => b.date.localeCompare(a.date));

  const [form, setForm] = useState({ title: "", date: todayIso(), marks: "", totalMarks: "200" });

  const pct = (t: { marks: number; totalMarks: number }) =>
    t.totalMarks > 0 ? Math.round((t.marks / t.totalMarks) * 100) : 0;
  const average = tests.length ? Math.round(tests.reduce((a, t) => a + pct(t), 0) / tests.length) : 0;
  const best = tests.length ? Math.max(...tests.map(pct)) : 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.marks === "") return toast.error("Enter your marks");
    try {
      await addTest({
        title: form.title.trim() || undefined,
        date: form.date,
        marks: Number(form.marks),
        totalMarks: Number(form.totalMarks),
      }).unwrap();
      toast.success("Mock test saved");
      setForm({ ...form, title: "", marks: "" });
      refetch();
    } catch (err) {
      toast.error(errorOf(err, "Could not save the mock test"));
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this mock test?")) return;
    try {
      await deleteTest(id).unwrap();
      refetch();
    } catch (err) {
      toast.error(errorOf(err, "Could not delete"));
    }
  };

  return (
    <div>
      <h1 className="text-2xl font-bold font-Poppins text-navy dark:text-white mb-1">
        Mock tests
      </h1>
      <p className="text-sm text-surface-500 font-Poppins mb-4">
        Log mock tests you took outside Super100 to track your progress.
      </p>

      {tests.length > 0 && (
        <div className="grid grid-cols-3 gap-3 mb-5">
          {[
            ["Tests", String(tests.length)],
            ["Average", `${average}%`],
            ["Best", `${best}%`],
          ].map(([label, value]) => (
            <div key={label} className="rounded-2xl border border-surface-100 dark:border-surface-800 p-3 sm:p-4 min-w-0">
              <p className="text-[12px] font-Poppins text-surface-400">{label}</p>
              <p className="text-xl font-bold font-Poppins text-navy dark:text-white">{value}</p>
            </div>
          ))}
        </div>
      )}

      <form
        onSubmit={submit}
        className="grid grid-cols-2 sm:grid-cols-5 gap-3 rounded-2xl border border-surface-100 dark:border-surface-800 p-4 mb-6"
      >
        <input
          className={`${inputCls} col-span-2`}
          placeholder="Test name (optional)"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
        />
        <input
          type="date"
          max={todayIso()}
          className={inputCls}
          value={form.date}
          onChange={(e) => setForm({ ...form, date: e.target.value })}
        />
        <input
          type="number"
          min={0}
          step="any"
          className={inputCls}
          placeholder="Marks"
          value={form.marks}
          onChange={(e) => setForm({ ...form, marks: e.target.value })}
        />
        <input
          type="number"
          min={1}
          className={inputCls}
          placeholder="Full marks"
          value={form.totalMarks}
          onChange={(e) => setForm({ ...form, totalMarks: e.target.value })}
        />
        <button
          type="submit"
          disabled={adding}
          className="col-span-2 sm:col-span-5 h-10 rounded-xl bg-brand-600 text-white font-Poppins text-sm disabled:opacity-50"
        >
          {adding ? "Saving…" : "Add mock test"}
        </button>
      </form>

      {tests.length === 0 ? (
        <p className="text-sm text-surface-400 font-Poppins">No mock tests logged yet.</p>
      ) : (
        <div className="space-y-2">
          {tests.map((t) => (
            <div key={t._id} className="flex items-center gap-3 rounded-xl border border-surface-100 dark:border-surface-800 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-Poppins font-medium text-navy dark:text-white truncate">
                  {t.title || "Mock test"}
                </p>
                <p className="text-[12px] font-Poppins text-surface-400">
                  {new Date(`${t.date}T00:00:00`).toLocaleDateString()}
                </p>
              </div>
              <div className="text-right">
                <p className="text-sm font-Poppins font-semibold text-navy dark:text-white">
                  {t.marks} / {t.totalMarks}
                </p>
                <p className="text-[12px] font-Poppins text-brand-600">{pct(t)}%</p>
              </div>
              <button
                onClick={() => remove(t._id)}
                title="Delete"
                className="p-2 rounded-lg text-surface-400 hover:text-red-500"
              >
                <FiTrash2 size={15} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default MockTests;
