"use client";
import React, { useState } from "react";
import toast from "react-hot-toast";
import { FiEdit2, FiPlus, FiUserMinus, FiUserCheck } from "react-icons/fi";
import { styles } from "@/app/styles/style";
import Modal from "@/app/components/ui/Modal";
import {
  Subject,
  apiError,
  useCreateSubjectAdminMutation,
  useGetAdminSubjectsQuery,
  useGetSubjectAdminsQuery,
  useRemoveSubjectAdminMutation,
  useUpdateSubjectAdminSubjectsMutation,
} from "@/redux/features/subjects/subjectsApi";

// "Biology (Super 100 – CEE)" — subjects can share a name across batches
export const subjectLabel = (s: Subject) =>
  s.batches?.length ? `${s.name} (${s.batches.map((b) => b.name).join(", ")})` : s.name;

export const SubjectChecklist = ({
  subjects,
  value,
  onChange,
}: {
  subjects: Subject[];
  value: string[];
  onChange: (ids: string[]) => void;
}) => (
  <div className="border border-surface-200 dark:border-surface-700 rounded-xl p-3 max-h-64 overflow-y-auto space-y-1.5">
    {subjects.length === 0 ? (
      <p className="text-sm text-surface-500 font-Poppins">No subjects yet — create them on the Subjects page.</p>
    ) : (
      subjects.map((s) => (
        <label key={s._id} className="flex items-center gap-2 cursor-pointer text-sm font-Poppins text-surface-800 dark:text-surface-200">
          <input
            type="checkbox"
            checked={value.includes(s._id)}
            onChange={() =>
              onChange(value.includes(s._id) ? value.filter((x) => x !== s._id) : [...value, s._id])
            }
          />
          <span className="flex-1 truncate">{subjectLabel(s)}</span>
          {!s.isActive && <span className="text-[11px] text-amber-600">hidden</span>}
        </label>
      ))
    )}
  </div>
);

type Form = { mode: "create" | "edit"; userId?: string; email: string; name: string; password: string; subjectIds: string[] };

const SubjectAdmins = () => {
  const { data, isLoading, refetch } = useGetSubjectAdminsQuery(undefined, { refetchOnMountOrArgChange: true });
  const { data: subjectsData } = useGetAdminSubjectsQuery(undefined, { refetchOnMountOrArgChange: true });
  const [createAdmin, { isLoading: creating }] = useCreateSubjectAdminMutation();
  const [updateSubjects, { isLoading: updating }] = useUpdateSubjectAdminSubjectsMutation();
  const [removeAdmin] = useRemoveSubjectAdminMutation();
  const [form, setForm] = useState<Form | null>(null);
  const [needsAccount, setNeedsAccount] = useState(false);

  const subjects: Subject[] = subjectsData?.subjects ?? [];
  const admins: any[] = data?.admins ?? [];

  const submit = async () => {
    if (!form) return;
    if (form.subjectIds.length === 0 && form.mode === "create") return toast.error("Pick at least one subject");
    try {
      if (form.mode === "create") {
        await createAdmin({
          email: form.email.trim(),
          subjectIds: form.subjectIds,
          ...(needsAccount ? { name: form.name.trim(), password: form.password } : {}),
        }).unwrap();
        toast.success("Subject admin added");
      } else {
        await updateSubjects({ userId: form.userId!, subjectIds: form.subjectIds }).unwrap();
        toast.success("Subjects updated");
      }
      setForm(null);
      setNeedsAccount(false);
      refetch();
    } catch (e: any) {
      // no account with that email → ask for name/password to create one
      if (e?.status === 404 && form.mode === "create" && !needsAccount) {
        setNeedsAccount(true);
        toast("No account uses this email. Enter a name and password to create one.");
        return;
      }
      toast.error(apiError(e, "Could not save"));
    }
  };

  const remove = async (a: any) => {
    if (!window.confirm(`Remove ${a.name} as subject admin? They become a normal student account.`)) return;
    try {
      await removeAdmin(a._id).unwrap();
      toast.success("Removed");
      refetch();
    } catch (e) {
      toast.error(apiError(e, "Could not remove"));
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto p-4 sm:p-6">
      <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
        <div>
          <h1 className={styles.heading3}>Subject Admins</h1>
          <p className={`${styles.small} mt-1 max-w-2xl`}>
            Teachers who can manage only the content of their assigned subjects: chapters, videos, notes and live classes.
            They cannot see other subjects, prices, payments, students or other admins.
          </p>
        </div>
        <button
          className={styles.button}
          onClick={() => {
            setNeedsAccount(false);
            setForm({ mode: "create", email: "", name: "", password: "", subjectIds: [] });
          }}
        >
          <FiPlus /> Add subject admin
        </button>
      </div>

      {isLoading ? (
        <p className={styles.body}>Loading…</p>
      ) : admins.length === 0 ? (
        <div className={`${styles.card} p-8 text-center`}>
          <FiUserCheck className="mx-auto mb-3 text-surface-400" size={28} />
          <p className={styles.body}>No subject admins yet.</p>
        </div>
      ) : (
        <div className={`${styles.card} overflow-x-auto`}>
          <table className="w-full text-sm font-Poppins">
            <thead>
              <tr className="text-left text-surface-500 border-b border-surface-100 dark:border-surface-800">
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Subjects</th>
                <th className="px-4 py-3" />
              </tr>
            </thead>
            <tbody>
              {admins.map((a) => (
                <tr key={a._id} className="border-b last:border-b-0 border-surface-100 dark:border-surface-800 text-surface-800 dark:text-surface-200">
                  <td className="px-4 py-3 font-semibold">{a.name}</td>
                  <td className="px-4 py-3">{a.email}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {a.subjects.length === 0 ? (
                        <span className="text-surface-400">None</span>
                      ) : (
                        a.subjects.map((s: any) => (
                          <span key={s._id} className="px-2 py-0.5 rounded-full bg-brand-50 dark:bg-brand-950/40 text-brand-700 dark:text-brand-300 text-xs">
                            {s.name}
                          </span>
                        ))
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap text-right">
                    <button
                      className={`${styles["button-ghost"]} !px-2`}
                      aria-label="Edit subjects"
                      onClick={() =>
                        setForm({
                          mode: "edit",
                          userId: a._id,
                          email: a.email,
                          name: a.name,
                          password: "",
                          subjectIds: a.subjects.map((s: any) => s._id),
                        })
                      }
                    >
                      <FiEdit2 />
                    </button>
                    <button className={`${styles["button-ghost"]} !px-2 !text-red-600`} aria-label="Remove" onClick={() => remove(a)}>
                      <FiUserMinus />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={!!form}
        onClose={() => setForm(null)}
        title={form?.mode === "edit" ? `Subjects for ${form?.name}` : "Add subject admin"}
        maxWidth="lg"
      >
        {form && (
          <div className="space-y-4">
            {form.mode === "create" && (
              <div>
                <label className={styles.label}>Email *</label>
                <input
                  className={styles.input}
                  type="email"
                  autoComplete="username"
                  value={form.email}
                  placeholder="teacher@example.com"
                  onChange={(e) => {
                    setNeedsAccount(false);
                    setForm({ ...form, email: e.target.value });
                  }}
                />
                <p className="text-xs text-surface-400 font-Poppins mt-1">
                  An existing account is promoted. If none exists you can create one here.
                </p>
              </div>
            )}
            {needsAccount && form.mode === "create" && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className={styles.label}>Name *</label>
                  <input className={styles.input} autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                </div>
                <div>
                  <label className={styles.label}>Password * (min 6)</label>
                  <input className={styles.input} type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
                </div>
              </div>
            )}
            <div>
              <label className={styles.label}>Subjects *</label>
              <SubjectChecklist subjects={subjects} value={form.subjectIds} onChange={(subjectIds) => setForm({ ...form, subjectIds })} />
            </div>
            <div className="flex justify-end gap-2">
              <button className={styles["button-secondary"]} onClick={() => setForm(null)}>Cancel</button>
              <button className={styles.button} disabled={creating || updating} onClick={submit}>
                {creating || updating ? "Saving…" : form.mode === "edit" ? "Save" : needsAccount ? "Create account" : "Add"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SubjectAdmins;
