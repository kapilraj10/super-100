"use client";
import React, { useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { useSelector } from "react-redux";
import { FiBook, FiEdit2, FiPlus, FiTrash2, FiVideo, FiFileText, FiLayers } from "react-icons/fi";
import { styles } from "@/app/styles/style";
import Modal from "@/app/components/ui/Modal";
import { isSuperAdmin } from "@/app/utils/roles";
import {
  Subject,
  apiError,
  useCreateSubjectMutation,
  useDeleteSubjectMutation,
  useGetAdminSubjectsQuery,
  useUpdateSubjectMutation,
} from "@/redux/features/subjects/subjectsApi";

type Draft = {
  _id?: string;
  name: string;
  description: string;
  order: number;
  isActive: boolean;
  thumbnail: string; // https url or a new data URL
};

const emptyDraft: Draft = { name: "", description: "", order: 0, isActive: true, thumbnail: "" };

const readAsDataUrl = (file: File) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });

const AdminSubjects = () => {
  const { user } = useSelector((state: any) => state.auth);
  const superAdmin = isSuperAdmin(user);
  const { data, isLoading, refetch } = useGetAdminSubjectsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [createSubject, { isLoading: creating }] = useCreateSubjectMutation();
  const [updateSubject, { isLoading: updating }] = useUpdateSubjectMutation();
  const [deleteSubject] = useDeleteSubjectMutation();
  const [draft, setDraft] = useState<Draft | null>(null);

  const subjects: Subject[] = data?.subjects ?? [];

  const save = async () => {
    if (!draft) return;
    if (!draft.name.trim()) return toast.error("Enter a subject name");
    const body: any = {
      name: draft.name.trim(),
      description: draft.description,
      order: Number(draft.order) || 0,
      isActive: draft.isActive,
      thumbnail: draft.thumbnail || null,
    };
    try {
      if (draft._id) await updateSubject({ id: draft._id, data: body }).unwrap();
      else await createSubject(body).unwrap();
      toast.success(draft._id ? "Subject updated" : "Subject created");
      setDraft(null);
      refetch();
    } catch (e) {
      toast.error(apiError(e, "Could not save the subject"));
    }
  };

  const remove = async (s: Subject) => {
    if (!window.confirm(`Delete "${s.name}"? This cannot be undone.`)) return;
    try {
      await deleteSubject(s._id).unwrap();
      toast.success("Subject deleted");
      refetch();
    } catch (e) {
      toast.error(apiError(e, "Could not delete the subject"));
    }
  };

  return (
    <div className="w-full max-w-6xl mx-auto p-4 sm:p-6">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
        <div>
          <h1 className={styles.heading3}>{superAdmin ? "Subjects" : "My Subjects"}</h1>
          <p className={`${styles.small} mt-1`}>
            {superAdmin
              ? "Each subject has its own chapters, videos, notes and live classes. Add subjects to batches from Create/Edit Course."
              : "Subjects assigned to you. You can add chapters, videos, notes and live classes."}
          </p>
        </div>
        {superAdmin && (
          <button className={styles.button} onClick={() => setDraft({ ...emptyDraft, order: subjects.length })}>
            <FiPlus /> New subject
          </button>
        )}
      </div>

      {isLoading ? (
        <p className={styles.body}>Loading…</p>
      ) : subjects.length === 0 ? (
        <div className={`${styles.card} p-8 text-center`}>
          <FiBook className="mx-auto mb-3 text-surface-400" size={28} />
          <p className={styles.body}>
            {superAdmin ? "No subjects yet. Create the first one." : "No subjects are assigned to you yet. Ask a super admin."}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {subjects.map((s) => (
            <div key={s._id} className={`${styles.card} p-5 flex flex-col`}>
              <div className="flex items-start gap-3">
                {s.thumbnail?.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={s.thumbnail.url} alt="" className="w-12 h-12 rounded-xl object-cover shrink-0" />
                ) : (
                  <div className="w-12 h-12 rounded-xl bg-brand-50 dark:bg-brand-950/40 text-brand-600 flex items-center justify-center shrink-0">
                    <FiBook size={20} />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-Poppins font-semibold text-navy dark:text-white truncate">{s.name}</p>
                  <p className="text-xs text-surface-400 font-Poppins truncate">/{s.slug}</p>
                  {!s.isActive && (
                    <span className="inline-block mt-1 text-[11px] font-Poppins px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                      Hidden from students
                    </span>
                  )}
                </div>
              </div>

              <div className="flex gap-4 mt-4 text-xs text-surface-500 font-Poppins">
                <span className="flex items-center gap-1"><FiLayers /> {s.stats?.chapters ?? 0} chapters</span>
                <span className="flex items-center gap-1"><FiVideo /> {s.stats?.videos ?? 0}</span>
                <span className="flex items-center gap-1"><FiFileText /> {s.stats?.pdfs ?? 0}</span>
              </div>

              {superAdmin && (
                <div className="mt-3 space-y-1 text-xs font-Poppins text-surface-500">
                  <p className="truncate">
                    <span className="font-semibold">Batches:</span>{" "}
                    {s.batches?.length ? s.batches.map((b) => b.name).join(", ") : "—"}
                  </p>
                  <p className="truncate">
                    <span className="font-semibold">Teachers:</span>{" "}
                    {s.admins?.length ? s.admins.map((a) => a.name).join(", ") : "—"}
                  </p>
                </div>
              )}

              <div className="flex gap-2 mt-auto pt-4">
                <Link href={`/admin/subjects/${s._id}`} className={`${styles.button} !px-4 !py-2 flex-1`}>
                  Manage content
                </Link>
                {superAdmin && (
                  <>
                    <button
                      aria-label="Edit subject"
                      className={`${styles["button-secondary"]} !px-3 !py-2`}
                      onClick={() =>
                        setDraft({
                          _id: s._id,
                          name: s.name,
                          description: s.description ?? "",
                          order: s.order ?? 0,
                          isActive: s.isActive,
                          thumbnail: s.thumbnail?.url ?? "",
                        })
                      }
                    >
                      <FiEdit2 />
                    </button>
                    <button
                      aria-label="Delete subject"
                      className={`${styles["button-secondary"]} !px-3 !py-2 !text-red-600`}
                      onClick={() => remove(s)}
                    >
                      <FiTrash2 />
                    </button>
                  </>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal open={!!draft} onClose={() => setDraft(null)} title={draft?._id ? "Edit subject" : "New subject"} maxWidth="lg">
        {draft && (
          <div className="space-y-4">
            <div>
              <label className={styles.label}>Name *</label>
              <input
                className={styles.input}
                value={draft.name}
                maxLength={120}
                placeholder="e.g. Biology"
                onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              />
            </div>
            <div>
              <label className={styles.label}>Description</label>
              <textarea
                className={`${styles.input} !h-24 py-2`}
                value={draft.description}
                onChange={(e) => setDraft({ ...draft, description: e.target.value })}
              />
            </div>
            <div className="flex gap-4">
              <div className="w-28">
                <label className={styles.label}>Order</label>
                <input
                  type="number"
                  className={styles.input}
                  value={draft.order}
                  onChange={(e) => setDraft({ ...draft, order: Number(e.target.value) })}
                />
              </div>
              <label className="flex items-center gap-2 mt-6 text-sm font-Poppins text-surface-700 dark:text-surface-300">
                <input
                  type="checkbox"
                  checked={draft.isActive}
                  onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                />
                Visible to students
              </label>
            </div>
            <div>
              <label className={styles.label}>Icon / thumbnail</label>
              <div className="flex items-center gap-3 mt-1">
                {draft.thumbnail && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={draft.thumbnail} alt="" className="w-14 h-14 rounded-xl object-cover" />
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="text-sm font-Poppins text-surface-600 dark:text-surface-300"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (file) setDraft({ ...draft, thumbnail: await readAsDataUrl(file) });
                  }}
                />
                {draft.thumbnail && (
                  <button className="text-xs text-red-600 font-Poppins" onClick={() => setDraft({ ...draft, thumbnail: "" })}>
                    Remove
                  </button>
                )}
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button className={styles["button-secondary"]} onClick={() => setDraft(null)}>
                Cancel
              </button>
              <button className={styles.button} disabled={creating || updating} onClick={save}>
                {creating || updating ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default AdminSubjects;
