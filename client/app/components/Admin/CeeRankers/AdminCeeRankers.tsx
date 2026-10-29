"use client";
import React, { useMemo, useState } from "react";
import { toast } from "react-hot-toast";
import { AiOutlineDelete, AiOutlineEdit, AiOutlinePlus } from "react-icons/ai";
import { FiUpload, FiUser, FiX } from "react-icons/fi";
import Loader from "../../Loader/Loader";
import Modal from "../../ui/Modal";
import {
  CeeRanker,
  CeeRankerPayload,
  useCreateCeeRankerMutation,
  useDeleteCeeRankerMutation,
  useGetAdminCeeRankersQuery,
  useUpdateCeeRankerMutation,
} from "@/redux/features/ceeRankers/ceeRankersApi";

const MAX_PHOTO_BYTES = 5 * 1024 * 1024;

const input =
  "w-full px-3 py-2 rounded-xl text-[13.5px] font-Poppins bg-surface-50 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 dark:text-white text-navy focus:border-brand-500 outline-none transition-colors";
const label = "block text-[13px] font-Poppins font-medium text-surface-700 dark:text-surface-300 mb-1";
const card =
  "rounded-2xl bg-white dark:bg-surface-900 ring-1 ring-surface-100 dark:ring-surface-800 shadow-soft dark:shadow-none";

interface FormState {
  id: string | null;
  name: string;
  rank: string;
  year: string;
  score: string;
  college: string;
  district: string;
  message: string;
  isPublished: boolean;
  photoUrl: string | null; // current saved photo
  newPhoto: string | null; // data URL picked now
  removePhoto: boolean;
}

const blank = (year: string): FormState => ({
  id: null,
  name: "",
  rank: "",
  year,
  score: "",
  college: "",
  district: "",
  message: "",
  isPublished: true,
  photoUrl: null,
  newPhoto: null,
  removePhoto: false,
});

const AdminCeeRankers = () => {
  const { data, isLoading, refetch } = useGetAdminCeeRankersQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [createRanker, { isLoading: creating }] = useCreateCeeRankerMutation();
  const [updateRanker, { isLoading: updating }] = useUpdateCeeRankerMutation();
  const [deleteRanker] = useDeleteCeeRankerMutation();

  const [form, setForm] = useState<FormState | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);

  const rankers = useMemo(() => data?.rankers ?? [], [data]);
  const byYear = useMemo(() => {
    const groups = new Map<number, CeeRanker[]>();
    for (const r of rankers) groups.set(r.year, [...(groups.get(r.year) ?? []), r]);
    return [...groups.entries()].sort((a, b) => b[0] - a[0]);
  }, [rankers]);
  const latestYear = byYear[0]?.[0] ? String(byYear[0][0]) : "";

  const patch = (changes: Partial<FormState>) => setForm((f) => (f ? { ...f, ...changes } : f));

  const edit = (r: CeeRanker) =>
    setForm({
      id: r._id,
      name: r.name,
      rank: String(r.rank),
      year: String(r.year),
      score: r.score != null ? String(r.score) : "",
      college: r.college ?? "",
      district: r.district ?? "",
      message: r.message ?? "",
      isPublished: r.isPublished,
      photoUrl: r.photo?.url ?? null,
      newPhoto: null,
      removePhoto: false,
    });

  const handlePhoto = (file: File | undefined) => {
    if (!file) return;
    if (!/^image\/(png|jpe?g|webp)$/.test(file.type)) return toast.error("The photo must be a PNG, JPG or WEBP image.");
    if (file.size > MAX_PHOTO_BYTES) return toast.error("The photo must be smaller than 5 MB.");
    const reader = new FileReader();
    reader.onloadend = () => patch({ newPhoto: reader.result as string, removePhoto: false });
    reader.readAsDataURL(file);
  };

  const save = async () => {
    if (!form) return;
    if (!form.name.trim()) return toast.error("Enter a name.");
    if (!/^\d+$/.test(form.rank) || Number(form.rank) < 1) return toast.error("Enter a CEE rank of 1 or higher.");
    if (!/^\d{4}$/.test(form.year)) return toast.error("Enter a four-digit year, for example 2081.");

    const payload: CeeRankerPayload = {
      name: form.name.trim(),
      rank: Number(form.rank),
      year: Number(form.year),
      score: form.score.trim() ? Number(form.score) : null,
      college: form.college.trim(),
      district: form.district.trim(),
      message: form.message.trim(),
      isPublished: form.isPublished,
    };
    if (form.newPhoto) payload.photo = form.newPhoto;
    else if (form.removePhoto) payload.photo = null;

    try {
      if (form.id) await updateRanker({ id: form.id, data: payload }).unwrap();
      else await createRanker(payload).unwrap();
      toast.success(form.id ? "Ranker updated" : "Ranker added");
      setForm(null);
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not save ranker");
    }
  };

  const togglePublished = async (r: CeeRanker) => {
    try {
      await updateRanker({ id: r._id, data: { isPublished: !r.isPublished } }).unwrap();
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not update ranker");
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    try {
      await deleteRanker(deleteId).unwrap();
      toast.success("Ranker deleted.");
      setDeleteId(null);
      refetch();
    } catch (error: any) {
      toast.error(error?.data?.message || "Could not delete ranker");
    }
  };

  if (isLoading) return <Loader />;

  const photoPreview = form ? form.newPhoto ?? (form.removePhoto ? null : form.photoUrl) : null;

  return (
    <div className="mt-[120px]">
      <div className="mx-auto max-w-[1100px] p-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[22px] font-Poppins font-semibold text-navy dark:text-white">CEE rankers</h1>
            <p className="text-[13.5px] font-Poppins text-surface-500 dark:text-surface-400">
              CEE toppers shown in the app under Rank → CEE Rankers. Test rankings are calculated automatically from quizzes.
            </p>
          </div>
          <button
            onClick={() => setForm(blank(latestYear))}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-[13.5px] font-Poppins font-medium text-white bg-brand-600 hover:bg-brand-700"
          >
            <AiOutlinePlus /> Add ranker
          </button>
        </div>

        {byYear.length === 0 ? (
          <div className={`${card} p-10 text-center text-[14px] font-Poppins text-surface-400`}>
            No CEE rankers yet. Add your toppers to show them in the app.
          </div>
        ) : (
          byYear.map(([year, list]) => (
            <div key={year} className={`${card} overflow-hidden`}>
              <div className="px-5 py-3 border-b border-surface-100 dark:border-surface-800 flex items-center justify-between">
                <p className="text-[15px] font-Poppins font-semibold text-navy dark:text-white">CEE {year}</p>
                <span className="text-[12.5px] font-Poppins text-surface-400">
                  {list.length} ranker{list.length === 1 ? "" : "s"}
                </span>
              </div>
              <div className="divide-y divide-surface-100 dark:divide-surface-800">
                {list.map((r) => (
                  <div key={r._id} className="flex items-center gap-4 px-5 py-3">
                    <span className="w-14 text-[15px] font-Poppins font-semibold text-brand-600 dark:text-brand-400">#{r.rank}</span>
                    {r.photo?.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={r.photo.url} alt={r.name} className="w-11 h-11 rounded-full object-cover" />
                    ) : (
                      <div className="w-11 h-11 rounded-full bg-surface-100 dark:bg-surface-800 flex items-center justify-center">
                        <FiUser className="text-surface-400" />
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] font-Poppins font-medium text-navy dark:text-white truncate">{r.name}</p>
                      <p className="text-[12.5px] font-Poppins text-surface-400 truncate">
                        {[r.score != null ? `Score ${r.score}` : null, r.college, r.district].filter(Boolean).join(" · ") || "—"}
                      </p>
                    </div>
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
                    <button onClick={() => edit(r)} className="p-2 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800" title="Edit">
                      <AiOutlineEdit className="text-brand-600 dark:text-brand-400" size={17} />
                    </button>
                    <button onClick={() => setDeleteId(r._id)} className="p-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30" title="Delete">
                      <AiOutlineDelete className="text-red-500" size={17} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? "Edit CEE ranker" : "Add CEE ranker"} maxWidth="xl">
        {form ? (
          <div className="space-y-3">
            <div className="flex items-center gap-4">
              {photoPreview ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoPreview} alt="Photo" className="w-16 h-16 rounded-full object-cover" />
              ) : (
                <div className="w-16 h-16 rounded-full bg-surface-100 dark:bg-surface-800 flex items-center justify-center">
                  <FiUser size={22} className="text-surface-400" />
                </div>
              )}
              <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-[13px] font-Poppins font-medium bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 cursor-pointer">
                <FiUpload /> {photoPreview ? "Change photo" : "Upload photo"}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    handlePhoto(e.target.files?.[0]);
                    e.target.value = "";
                  }}
                />
              </label>
              {photoPreview ? (
                <button
                  onClick={() => patch({ newPhoto: null, removePhoto: Boolean(form.photoUrl) })}
                  className="inline-flex items-center gap-1 text-[13px] font-Poppins text-red-500"
                >
                  <FiX /> Remove
                </button>
              ) : null}
            </div>

            <div>
              <label className={label}>Name *</label>
              <input className={input} value={form.name} maxLength={80} onChange={(e) => patch({ name: e.target.value })} />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className={label}>CEE rank *</label>
                <input className={input} inputMode="numeric" value={form.rank} placeholder="1" onChange={(e) => patch({ rank: e.target.value.replace(/\D/g, "") })} />
              </div>
              <div>
                <label className={label}>Year *</label>
                <input className={input} inputMode="numeric" maxLength={4} value={form.year} placeholder="2081" onChange={(e) => patch({ year: e.target.value.replace(/\D/g, "") })} />
              </div>
              <div>
                <label className={label}>Score</label>
                <input className={input} inputMode="decimal" value={form.score} placeholder="185" onChange={(e) => patch({ score: e.target.value.replace(/[^\d.]/g, "") })} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className={label}>College</label>
                <input className={input} value={form.college} maxLength={120} placeholder="IOM, Maharajgunj" onChange={(e) => patch({ college: e.target.value })} />
              </div>
              <div>
                <label className={label}>District</label>
                <input className={input} value={form.district} maxLength={60} placeholder="Kathmandu" onChange={(e) => patch({ district: e.target.value })} />
              </div>
            </div>
            <div>
              <label className={label}>Message (optional)</label>
              <textarea
                className={`${input} min-h-[70px]`}
                value={form.message}
                maxLength={300}
                placeholder="A tip or message for students"
                onChange={(e) => patch({ message: e.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-[13.5px] font-Poppins text-surface-700 dark:text-surface-300">
              <input type="checkbox" checked={form.isPublished} onChange={(e) => patch({ isPublished: e.target.checked })} />
              Published (visible in the app)
            </label>
            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setForm(null)}
                className="px-5 py-2 rounded-xl text-[14px] font-Poppins font-medium bg-surface-100 dark:bg-surface-800 text-surface-700 dark:text-surface-300"
              >
                Cancel
              </button>
              <button
                onClick={save}
                disabled={creating || updating}
                className="px-5 py-2 rounded-xl text-[14px] font-Poppins font-medium text-white bg-brand-600 hover:bg-brand-700 disabled:opacity-50"
              >
                {creating || updating ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal open={Boolean(deleteId)} onClose={() => setDeleteId(null)} title="Delete ranker?" maxWidth="sm">
        <p className="text-[14px] font-Poppins text-surface-600 dark:text-surface-300 mb-5">
          This ranker will be removed from the app. This can&apos;t be undone.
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

export default AdminCeeRankers;
