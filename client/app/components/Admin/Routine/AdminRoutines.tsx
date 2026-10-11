"use client";
import React, { useState } from "react";
import { toast } from "react-hot-toast";
import { AiOutlineDelete, AiOutlineEdit, AiOutlinePlus } from "react-icons/ai";
import { FiFileText, FiUpload, FiX } from "react-icons/fi";
import Loader from "../../Loader/Loader";
import Modal from "../../ui/Modal";
import {
  Routine,
  RoutineEntry,
  RoutinePayload,
  RoutineType,
  useCreateRoutineMutation,
  useDeleteRoutineMutation,
  useGetAdminRoutinesQuery,
  useUpdateRoutineMutation,
} from "@/redux/features/routines/routinesApi";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MAX_FILE_BYTES = 10 * 1024 * 1024;

const TYPE_LABEL: Record<RoutineType, string> = {
  class: "Class routine",
  study: "Study routine",
};

const input =
  "w-full px-3 py-2 rounded-xl text-[13.5px] font-Poppins bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 dark:text-white text-surface-900 focus:border-brand-500 outline-none transition-colors";
const label = "block text-[13px] font-Poppins font-medium text-surface-700 dark:text-surface-300 mb-1.5";
const card =
  "rounded-2xl bg-white dark:bg-surface-900 ring-1 ring-surface-100 dark:ring-surface-800 shadow-soft dark:shadow-none";

const emptyEntry = (day = 0, prev?: RoutineEntry): RoutineEntry => ({
  day,
  startTime: prev?.endTime ?? "06:00",
  endTime: prev ? addMinutes(prev.endTime, 60) : "07:00",
  subject: "",
  teacher: "",
  note: "",
});

function addMinutes(time: string, mins: number): string {
  const [h, m] = time.split(":").map(Number);
  const total = Math.min(23 * 60 + 59, h * 60 + m + mins);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

function to12h(time: string): string {
  const [h, m] = time.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

interface FormState {
  id: string | null;
  type: RoutineType;
  title: string;
  description: string;
  isPublished: boolean;
  entries: RoutineEntry[];
  existingFile: Routine["file"] | null;
  newFile: { dataUrl: string; name: string; mime: string } | null;
  removeFile: boolean;
}

const blankForm = (type: RoutineType): FormState => ({
  id: null,
  type,
  title: "",
  description: "",
  isPublished: true,
  entries: [emptyEntry(0)],
  existingFile: null,
  newFile: null,
  removeFile: false,
});

const AdminRoutines = () => {
  const { data, isLoading, refetch } = useGetAdminRoutinesQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [createRoutine, { isLoading: creating }] = useCreateRoutineMutation();
  const [updateRoutine, { isLoading: updating }] = useUpdateRoutineMutation();
  const [deleteRoutine] = useDeleteRoutineMutation();

  const [filter, setFilter] = useState<"all" | RoutineType>("all");
  const [form, setForm] = useState<FormState | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const routines = (data?.routines ?? []).filter((r) => filter === "all" || r.type === filter);
  const saving = creating || updating;

  const edit = (r: Routine) =>
    setForm({
      id: r._id,
      type: r.type,
      title: r.title,
      description: r.description ?? "",
      isPublished: r.isPublished,
      entries: r.entries.map((e) => ({ ...e })),
      existingFile: r.file?.url ? r.file : null,
      newFile: null,
      removeFile: false,
    });

  const patch = (changes: Partial<FormState>) => setForm((f) => (f ? { ...f, ...changes } : f));

  const setEntry = (i: number, changes: Partial<RoutineEntry>) =>
    setForm((f) =>
      f ? { ...f, entries: f.entries.map((e, j) => (j === i ? { ...e, ...changes } : e)) } : f,
    );

  const addEntry = () =>
    setForm((f) => {
      if (!f) return f;
      const last = f.entries[f.entries.length - 1];
      return { ...f, entries: [...f.entries, emptyEntry(last?.day ?? 0, last)] };
    });

  const handleFile = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type) && file.type !== "application/pdf") {
      return toast.error("Upload a PNG, JPG, WEBP image or a PDF");
    }
    if (file.size > MAX_FILE_BYTES) return toast.error("File must be under 10MB");
    const reader = new FileReader();
    reader.onloadend = () =>
      patch({
        newFile: { dataUrl: reader.result as string, name: file.name, mime: file.type },
        removeFile: false,
      });
    reader.readAsDataURL(file);
  };

  const save = async () => {
    if (!form) return;
    if (!form.title.trim()) return toast.error("Title is required");
    const entries = form.entries.filter((e) => e.subject.trim() || e.teacher?.trim() || e.note?.trim());
    const hasFile = form.newFile || (form.existingFile && !form.removeFile);
    if (entries.length === 0 && !hasFile) {
      return toast.error("Add at least one timetable row or upload a routine file");
    }

    const payload: RoutinePayload = {
      type: form.type,
      title: form.title.trim(),
      description: form.description.trim(),
      isPublished: form.isPublished,
      entries,
    };
    if (form.newFile) {
      payload.file = form.newFile.dataUrl;
      payload.fileName = form.newFile.name;
    } else if (form.removeFile) {
      payload.file = null;
    }

    try {
      if (form.id) await updateRoutine({ id: form.id, data: payload }).unwrap();
      else await createRoutine(payload).unwrap();
      toast.success(form.id ? "Routine updated" : "Routine published");
      setForm(null);
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not save routine");
    }
  };

  const togglePublished = async (r: Routine) => {
    try {
      await updateRoutine({ id: r._id, data: { isPublished: !r.isPublished } }).unwrap();
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not update routine");
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteRoutine(deleteId).unwrap();
      toast.success("Routine deleted");
      setDeleteId(null);
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not delete routine");
    }
  };

  if (isLoading) return <Loader />;

  // ------------------------------------------------------------------ editor
  if (form) {
    const fileUrl = form.newFile ? null : form.removeFile ? null : form.existingFile?.url;
    const fileName = form.newFile?.name ?? (fileUrl ? form.existingFile?.name || "Current file" : null);
    const fileIsImage = form.newFile
      ? form.newFile.mime.startsWith("image/")
      : (form.existingFile?.mimeType ?? "").startsWith("image/");
    const preview = form.newFile?.dataUrl ?? fileUrl;

    return (
      <div className="mt-[120px]">
        <div className="mx-auto max-w-[1100px] p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <h1 className="text-[22px] font-Poppins font-semibold text-surface-900 dark:text-white">
              {form.id ? "Edit routine" : "New routine"}
            </h1>
            <button
              onClick={() => setForm(null)}
              className="px-4 py-2 rounded-xl text-[13.5px] font-Poppins font-medium bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300"
            >
              Cancel
            </button>
          </div>

          <div className={`${card} p-5 space-y-4`}>
            <div>
              <span className={label}>Routine type</span>
              <div className="inline-flex rounded-xl bg-surface-100 dark:bg-surface-800 p-1">
                {(["class", "study"] as RoutineType[]).map((t) => (
                  <button
                    key={t}
                    onClick={() => patch({ type: t })}
                    className={`px-4 py-1.5 rounded-lg text-[13px] font-Poppins font-medium ${
                      form.type === t
                        ? "bg-white dark:bg-surface-900 text-brand-700 dark:text-brand-300 shadow-soft"
                        : "text-surface-500"
                    }`}
                  >
                    {t === "class" ? "Class routine (teachers)" : "Study routine (students)"}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <label className={label}>Title</label>
                <input
                  className={input}
                  value={form.title}
                  maxLength={100}
                  placeholder={form.type === "class" ? "e.g. MBBS Batch 2026 — Class Routine" : "e.g. Daily Study Plan"}
                  onChange={(e) => patch({ title: e.target.value })}
                />
              </div>
              <div>
                <label className={label}>Description (optional)</label>
                <input
                  className={input}
                  value={form.description}
                  maxLength={500}
                  placeholder="Shown under the title in the app"
                  onChange={(e) => patch({ description: e.target.value })}
                />
              </div>
            </div>
            <label className="flex items-center gap-2 text-[13.5px] font-Poppins text-surface-700 dark:text-surface-300">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => patch({ isPublished: e.target.checked })}
              />
              Published (visible to students in the app)
            </label>
          </div>

          {/* upload */}
          <div className={`${card} p-5 space-y-3`}>
            <p className="text-[15px] font-Poppins font-semibold text-surface-900 dark:text-white">
              Upload routine (image or PDF)
            </p>
            <p className="text-[12.5px] font-Poppins text-surface-400">
              Optional — upload a photo or PDF of the routine, add timetable rows below, or both.
            </p>
            {fileName ? (
              <div className="flex items-center gap-3 rounded-xl bg-surface-50 dark:bg-surface-800/60 p-3">
                {fileIsImage && preview ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={preview} alt="Routine" className="h-20 w-20 object-cover rounded-lg" />
                ) : (
                  <FiFileText size={28} className="text-brand-600" />
                )}
                <div className="flex-1 min-w-0">
                  <p className="text-[13.5px] font-Poppins text-surface-900 dark:text-white truncate">{fileName}</p>
                  {fileUrl ? (
                    <a href={fileUrl} target="_blank" rel="noreferrer" className="text-[12.5px] text-brand-600">
                      Open
                    </a>
                  ) : null}
                </div>
                <button
                  onClick={() => patch({ newFile: null, removeFile: Boolean(form.existingFile) })}
                  className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30"
                  title="Remove file"
                >
                  <FiX className="text-red-500" />
                </button>
              </div>
            ) : null}
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13.5px] font-Poppins font-medium bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 cursor-pointer">
              <FiUpload /> {fileName ? "Replace file" : "Choose file"}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,application/pdf"
                className="hidden"
                onChange={(e) => {
                  handleFile(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          </div>

          {/* timetable rows */}
          <div className={`${card} p-5 space-y-3`}>
            <div className="flex items-center justify-between">
              <p className="text-[15px] font-Poppins font-semibold text-surface-900 dark:text-white">
                Timetable
              </p>
              <span className="text-[12.5px] font-Poppins text-surface-400">
                {form.entries.length} row{form.entries.length === 1 ? "" : "s"} · sorted by day and time on save
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px]">
                <thead>
                  <tr className="text-left text-[12px] font-Poppins font-semibold uppercase tracking-wider text-surface-400">
                    <th className="py-2 pr-2">Day</th>
                    <th className="py-2 pr-2">Start</th>
                    <th className="py-2 pr-2">End</th>
                    <th className="py-2 pr-2">Subject</th>
                    <th className="py-2 pr-2">{form.type === "class" ? "Teacher" : "Topic / task"}</th>
                    <th className="py-2 pr-2">Note</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody>
                  {form.entries.map((e, i) => (
                    <tr key={i}>
                      <td className="py-1.5 pr-2 w-[130px]">
                        <select className={input} value={e.day} onChange={(ev) => setEntry(i, { day: Number(ev.target.value) })}>
                          {DAYS.map((d, idx) => (
                            <option key={d} value={idx}>{d}</option>
                          ))}
                        </select>
                      </td>
                      <td className="py-1.5 pr-2 w-[120px]">
                        <input type="time" className={input} value={e.startTime} onChange={(ev) => setEntry(i, { startTime: ev.target.value })} />
                      </td>
                      <td className="py-1.5 pr-2 w-[120px]">
                        <input type="time" className={input} value={e.endTime} onChange={(ev) => setEntry(i, { endTime: ev.target.value })} />
                      </td>
                      <td className="py-1.5 pr-2">
                        <input className={input} value={e.subject} maxLength={80} placeholder="Physics" onChange={(ev) => setEntry(i, { subject: ev.target.value })} />
                      </td>
                      <td className="py-1.5 pr-2">
                        <input
                          className={input}
                          value={e.teacher ?? ""}
                          maxLength={80}
                          placeholder={form.type === "class" ? "Teacher name" : "Revise chapter 3"}
                          onChange={(ev) => setEntry(i, { teacher: ev.target.value })}
                        />
                      </td>
                      <td className="py-1.5 pr-2">
                        <input className={input} value={e.note ?? ""} maxLength={200} placeholder="Room / link" onChange={(ev) => setEntry(i, { note: ev.target.value })} />
                      </td>
                      <td className="py-1.5 w-[40px]">
                        <button
                          onClick={() => patch({ entries: form.entries.filter((_, j) => j !== i) })}
                          className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30"
                          title="Remove row"
                        >
                          <AiOutlineDelete className="text-red-500" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              onClick={addEntry}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-[13.5px] font-Poppins font-medium bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300"
            >
              <AiOutlinePlus /> Add row
            </button>
          </div>

          <div className="flex justify-end">
            <button
              onClick={save}
              disabled={saving}
              className="px-6 py-2.5 rounded-xl text-[14px] font-Poppins font-medium text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50"
            >
              {saving ? "Saving..." : form.id ? "Save changes" : "Publish routine"}
            </button>
          </div>
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------------- list
  return (
    <div className="mt-[120px]">
      <div className="mx-auto max-w-[1100px] p-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-Poppins font-semibold text-surface-900 dark:text-white">Routines</h1>
            <p className="text-[13.5px] font-Poppins text-surface-500 dark:text-surface-400">
              Class routines (teachers&apos; class times) and study routines shown in the app under Quick Start → Routine.
            </p>
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setForm(blankForm("class"))}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13.5px] font-Poppins font-medium text-white bg-brand-600 hover:bg-brand-700"
            >
              <AiOutlinePlus /> Class routine
            </button>
            <button
              onClick={() => setForm(blankForm("study"))}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13.5px] font-Poppins font-medium text-brand-700 dark:text-brand-300 bg-brand-50 dark:bg-brand-950/40"
            >
              <AiOutlinePlus /> Study routine
            </button>
          </div>
        </div>

        <div className="inline-flex rounded-xl bg-surface-100 dark:bg-surface-800 p-1">
          {(["all", "class", "study"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`px-4 py-1.5 rounded-lg text-[13px] font-Poppins font-medium ${
                filter === f ? "bg-white dark:bg-surface-900 text-brand-700 dark:text-brand-300 shadow-soft" : "text-surface-500"
              }`}
            >
              {f === "all" ? "All" : TYPE_LABEL[f]}
            </button>
          ))}
        </div>

        {routines.length === 0 ? (
          <div className={`${card} p-10 text-center text-[14px] font-Poppins text-surface-400`}>
            No routines yet. Create a class routine or a study routine to show it in the app.
          </div>
        ) : (
          <div className="grid md:grid-cols-2 gap-4">
            {routines.map((r) => (
              <div key={r._id} className={`${card} p-5 space-y-3`}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <span
                      className={`inline-block px-2.5 py-0.5 rounded-full text-[11.5px] font-semibold ${
                        r.type === "class"
                          ? "bg-brand-50 text-brand-700 dark:bg-brand-950/40 dark:text-brand-300"
                          : "bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300"
                      }`}
                    >
                      {TYPE_LABEL[r.type]}
                    </span>
                    <p className="text-[15.5px] font-Poppins font-semibold text-surface-900 dark:text-white mt-1.5">
                      {r.title}
                    </p>
                    {r.description ? (
                      <p className="text-[12.5px] font-Poppins text-surface-400">{r.description}</p>
                    ) : null}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => edit(r)} className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800" title="Edit">
                      <AiOutlineEdit className="text-brand-600 dark:text-brand-400" size={17} />
                    </button>
                    <button onClick={() => setDeleteId(r._id)} className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30" title="Delete">
                      <AiOutlineDelete className="text-red-500" size={17} />
                    </button>
                  </div>
                </div>

                {r.entries.length > 0 ? (
                  <div className="space-y-1">
                    {r.entries.slice(0, 4).map((e, i) => (
                      <p key={i} className="text-[12.5px] font-Poppins text-surface-600 dark:text-surface-300">
                        <span className="text-surface-400">{DAYS[e.day].slice(0, 3)} {to12h(e.startTime)}–{to12h(e.endTime)}</span>{" "}
                        · {e.subject}
                        {e.teacher ? ` · ${e.teacher}` : ""}
                      </p>
                    ))}
                    {r.entries.length > 4 ? (
                      <p className="text-[12px] font-Poppins text-surface-400">+{r.entries.length - 4} more rows</p>
                    ) : null}
                  </div>
                ) : null}

                <div className="flex items-center justify-between pt-1">
                  {r.file?.url ? (
                    <a href={r.file.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 text-[12.5px] font-Poppins text-brand-600">
                      <FiFileText /> {r.file.mimeType === "application/pdf" ? "PDF" : "Image"} attached
                    </a>
                  ) : (
                    <span />
                  )}
                  <button
                    onClick={() => togglePublished(r)}
                    className={`px-3 py-1 rounded-full text-[12px] font-Poppins font-semibold ${
                      r.isPublished
                        ? "bg-green-50 text-green-700 dark:bg-green-950/40 dark:text-green-300"
                        : "bg-surface-100 text-surface-500 dark:bg-surface-800"
                    }`}
                    title="Click to toggle"
                  >
                    {r.isPublished ? "Published" : "Hidden"}
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal open={Boolean(deleteId)} onClose={() => setDeleteId(null)} title="Delete routine?" maxWidth="sm">
        <p className="text-[14px] font-Poppins text-surface-600 dark:text-surface-300 mb-5">
          Students will no longer see this routine. This can&apos;t be undone.
        </p>
        <div className="flex justify-end gap-3">
          <button
            onClick={() => setDeleteId(null)}
            className="px-5 py-2 rounded-xl text-[14px] font-Poppins font-medium bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300"
          >
            Cancel
          </button>
          <button
            onClick={confirmDelete}
            className="px-5 py-2 rounded-xl text-[14px] font-Poppins font-medium text-white bg-red-600 hover:bg-red-700"
          >
            Delete
          </button>
        </div>
      </Modal>
    </div>
  );
};

export default AdminRoutines;
