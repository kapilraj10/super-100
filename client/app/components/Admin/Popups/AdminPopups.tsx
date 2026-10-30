"use client";
import React, { useState } from "react";
import toast from "react-hot-toast";
import { FiImage, FiTrash2, FiX } from "react-icons/fi";
import { styles } from "@/app/styles/style";
import {
  useCreatePopupMutation,
  useDeletePopupMutation,
  useGetAdminPopupsQuery,
  useUpdatePopupStatusMutation,
} from "@/redux/features/popups/popupsApi";

const emptyForm = {
  title: "",
  message: "",
  image: "",
  linkUrl: "",
  linkText: "",
  sendNotification: true,
};

const errorMessage = (err: any, fallback: string) =>
  err?.data?.message || fallback;

// send a popup: it shows on the website homepage and, when chosen, goes to every
// student as an app notification
const AdminPopups = () => {
  const { data, refetch } = useGetAdminPopupsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [createPopup, { isLoading: isSending }] = useCreatePopupMutation();
  const [updateStatus] = useUpdatePopupStatusMutation();
  const [deletePopup] = useDeletePopupMutation();
  const [form, setForm] = useState(emptyForm);

  const popups = data?.popups ?? [];

  const pickImage = (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Please choose an image file");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image must be under 5 MB");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, image: String(reader.result) }));
    reader.readAsDataURL(file);
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim()) return toast.error("Title is required");
    if (form.linkUrl.trim() && !/^https?:\/\//i.test(form.linkUrl.trim()))
      return toast.error("Link must start with http:// or https://");
    try {
      await createPopup({ ...form, image: form.image || undefined }).unwrap();
      toast.success(
        form.sendNotification
          ? "Popup is live and the app notification is being sent."
          : "Popup is live on the homepage.",
      );
      setForm(emptyForm);
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, "Could not send popup"));
    }
  };

  const toggle = async (id: string, isActive: boolean) => {
    try {
      await updateStatus({ id, isActive }).unwrap();
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, "Could not update popup"));
    }
  };

  const remove = async (id: string) => {
    if (!window.confirm("Delete this popup?")) return;
    try {
      await deletePopup(id).unwrap();
      toast.success("Popup deleted");
      refetch();
    } catch (err) {
      toast.error(errorMessage(err, "Could not delete popup"));
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-6">
      <h1 className={`${styles.heading3}`}>Popups</h1>
      <p className="pb-5 text-[15px] text-black dark:text-white">
        A popup shows once to each visitor on the website homepage. It can also be
        sent to every student as an app notification.
      </p>

      <form
        onSubmit={submit}
        className="space-y-4 border border-surface-200 dark:border-surface-700 rounded-lg p-5"
      >
        <div>
          <label className={styles.label}>Title *</label>
          <input
            className={styles.input}
            value={form.title}
            maxLength={120}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            placeholder="e.g. New CEE Model Exam this Saturday"
          />
        </div>
        <div>
          <label className={styles.label}>Message</label>
          <textarea
            rows={4}
            className={`${styles.input} !h-auto py-2`}
            value={form.message}
            onChange={(e) => setForm({ ...form, message: e.target.value })}
            placeholder="Details shown in the popup and the notification"
          />
        </div>
        <div>
          <label className={styles.label}>Image</label>
          {form.image ? (
            <div className="relative inline-block mt-1">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={form.image} alt="" className="max-h-[200px] rounded border border-surface-200 dark:border-surface-700" />
              <button
                type="button"
                onClick={() => setForm({ ...form, image: "" })}
                className="absolute -top-2 -right-2 bg-red-500 text-white rounded-full p-[3px]"
                title="Remove image"
              >
                <FiX size={12} />
              </button>
            </div>
          ) : (
            <label className="flex items-center gap-2 mt-1 text-[14px] text-brand-600 cursor-pointer">
              <FiImage /> Add image (optional)
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  pickImage(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </label>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className={styles.label}>Button link</label>
            <input
              className={styles.input}
              value={form.linkUrl}
              onChange={(e) => setForm({ ...form, linkUrl: e.target.value })}
              placeholder="https://super100.online/quizzes"
            />
          </div>
          <div>
            <label className={styles.label}>Button text</label>
            <input
              className={styles.input}
              value={form.linkText}
              maxLength={40}
              onChange={(e) => setForm({ ...form, linkText: e.target.value })}
              placeholder="Learn more"
            />
          </div>
        </div>
        <label className="flex items-center gap-2 text-black dark:text-white text-[14px]">
          <input
            type="checkbox"
            checked={form.sendNotification}
            onChange={(e) => setForm({ ...form, sendNotification: e.target.checked })}
          />
          Also send as app notification to all students
        </label>
        <input
          type="submit"
          disabled={isSending}
          value={isSending ? "Sending…" : "Send Popup"}
          className={`${styles.button} cursor-pointer disabled:opacity-50`}
        />
      </form>

      <h2 className="text-[20px] font-Poppins font-semibold text-black dark:text-white mt-8 mb-3">
        Sent popups
      </h2>
      {popups.length === 0 ? (
        <p className="text-[14px] text-surface-500">No popups yet.</p>
      ) : (
        <div className="space-y-3">
          {popups.map((p) => (
            <div
              key={p._id}
              className="flex items-start gap-4 border border-surface-200 dark:border-surface-700 rounded-lg p-4"
            >
              {p.image?.url && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.image.url} alt="" className="w-20 h-20 object-cover rounded" />
              )}
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-black dark:text-white">{p.title}</p>
                {p.message && (
                  <p className="text-[13px] text-surface-500 line-clamp-2 whitespace-pre-wrap">
                    {p.message}
                  </p>
                )}
                <p className="text-[12px] text-surface-400 mt-1">
                  {new Date(p.createdAt).toLocaleString()}
                  {p.notifiedCount ? ` · notified ${p.notifiedCount} students` : ""}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <label className="flex items-center gap-1.5 text-[13px] text-black dark:text-white">
                  <input
                    type="checkbox"
                    checked={p.isActive}
                    onChange={(e) => toggle(p._id, e.target.checked)}
                  />
                  Show on homepage
                </label>
                <button
                  type="button"
                  onClick={() => remove(p._id)}
                  className="p-1.5 rounded bg-red-500 text-white"
                  title="Delete"
                >
                  <FiTrash2 size={14} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminPopups;
