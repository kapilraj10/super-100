"use client";
import React, { FC, useEffect, useState } from "react";
import toast from "react-hot-toast";
import { styles } from "@/app/styles/style";
import {
  useCreateLiveClassMutation,
  useDeleteLiveClassMutation,
  useGetAdminLiveClassesQuery,
  useUpdateLiveClassMutation,
} from "@/redux/features/liveclass/liveClassApi";

type Props = {};

const AdminLiveClasses: FC<Props> = () => {
  const {
    data,
    isLoading,
    refetch,
  } = useGetAdminLiveClassesQuery(undefined, {});
  const [createLiveClass, { isSuccess: createSuccess, error: createError }] =
    useCreateLiveClassMutation();
  const [
    updateLiveClass,
    { isSuccess: updateSuccess, error: updateError },
  ] = useUpdateLiveClassMutation();
  const [
    deleteLiveClass,
    { isSuccess: deleteSuccess, error: deleteError },
  ] = useDeleteLiveClassMutation();

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [scheduledAtLocal, setScheduledAtLocal] = useState("");
  const [durationMinutes, setDurationMinutes] = useState(60);
  const [manualUrl, setManualUrl] = useState("");

  useEffect(() => {
    if (createSuccess) {
      toast.success("Live class created!");
      setTitle("");
      setDescription("");
      setScheduledAtLocal("");
      setManualUrl("");
      refetch();
    }
    if (deleteSuccess) {
      toast.success("Live class deleted");
      refetch();
    }
    if (updateSuccess) {
      toast.success("Live class updated");
      refetch();
    }
    if (createError) {
      const errorData: any = createError;
      toast.error(errorData?.data?.message || "Could not create class");
    }
    if (updateError) {
      toast.error("Could not update class");
    }
    if (deleteError) {
      toast.error("Could not delete class");
    }
  }, [createSuccess, createError, deleteSuccess, deleteError, updateSuccess, updateError, refetch]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !scheduledAtLocal) {
      toast.error("Title and schedule time are required");
      return;
    }
    await createLiveClass({
      title: title.trim(),
      description: description.trim() || undefined,
      scheduledAt: new Date(scheduledAtLocal).toISOString(),
      durationMinutes,
      joinUrl: manualUrl.trim() || undefined,
    });
  };

  const liveClasses = data?.liveClasses ?? [];

  const formatWhen = (iso: string) =>
    new Date(iso).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });

  return (
    <div className="w-full max-w-3xl mx-auto p-6">
      <h1 className={`${styles.heading3}`}>Live Classes</h1>
      <p className="pb-5 text-[15px] text-black dark:text-white">
        Schedule Jitsi Meet classes for your students. A private meeting room
        is generated automatically (JITSI_BASE_URL on the server picks the
        instance) — or paste a custom meeting link.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4 pb-8">
        <div>
          <label className={`${styles.label}`}>Title *</label>
          <input
            className={`${styles.input}`}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Biology Live Doubt Session"
          />
        </div>
        <div>
          <label className={`${styles.label}`}>Description</label>
          <textarea
            className={`${styles.input} !h-[90px]`}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="What will be covered?"
          />
        </div>
        <div className="flex gap-4 flex-wrap">
          <div className="flex-1 min-w-[220px]">
            <label className={`${styles.label}`}>Starts at *</label>
            <input
              type="datetime-local"
              className={`${styles.input}`}
              value={scheduledAtLocal}
              onChange={(e) => setScheduledAtLocal(e.target.value)}
            />
          </div>
          <div className="w-[140px]">
            <label className={`${styles.label}`}>Duration (min)</label>
            <input
              type="number"
              min={5}
              className={`${styles.input}`}
              value={durationMinutes}
              onChange={(e) => setDurationMinutes(Number(e.target.value))}
            />
          </div>
        </div>
        <div>
          <label className={`${styles.label}`}>
            Custom meeting link (optional)
          </label>
          <input
            className={`${styles.input}`}
            value={manualUrl}
            onChange={(e) => setManualUrl(e.target.value)}
            placeholder="https://meet.jit.si/your-room"
          />
        </div>
        <input
          type="submit"
          value="Schedule Class"
          className={`${styles.button} cursor-pointer`}
        />
      </form>

      <h2 className="text-[20px] font-Poppins font-semibold pb-3 text-black dark:text-white">
        Scheduled classes
      </h2>

      {isLoading ? (
        <p className="text-black dark:text-white">Loading...</p>
      ) : liveClasses.length === 0 ? (
        <p className="text-black dark:text-white">No live classes yet.</p>
      ) : (
        <ul className="space-y-3">
          {liveClasses.map((cls) => (
            <li
              key={cls._id}
              className="border border-slate-200 dark:border-slate-700 rounded-lg p-4 flex items-center gap-3 flex-wrap"
            >
              <div className="flex-1 min-w-[200px]">
                <p className="font-semibold text-black dark:text-white">
                  {cls.title}
                </p>
                <p className="text-[13px] text-slate-500">
                  {formatWhen(cls.scheduledAt)} · {cls.durationMinutes} min ·{" "}
                  <span
                    className={
                      cls.status === "cancelled"
                        ? "text-red-500"
                        : cls.status === "live"
                          ? "text-green-600"
                          : ""
                    }
                  >
                    {cls.status}
                  </span>
                  {cls.joinUrl ? " · link ready" : ""}
                </p>
              </div>
              <select
                value={cls.status}
                onChange={async (e) => {
                  await updateLiveClass({ id: cls._id, status: e.target.value });
                  refetch();
                }}
                className="border rounded px-2 py-1 bg-transparent text-black dark:text-white dark:bg-slate-800"
              >
                <option value="scheduled">scheduled</option>
                <option value="live">live</option>
                <option value="completed">completed</option>
                <option value="cancelled">cancelled</option>
              </select>
              {cls.joinUrl && (
                <a
                  href={cls.joinUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="bg-[#2190ff] text-white px-3 py-1.5 rounded text-[14px]"
                >
                  Open
                </a>
              )}
              <button
                onClick={async () => {
                  await deleteLiveClass(cls._id);
                  refetch();
                }}
                className="bg-red-500 text-white px-3 py-1.5 rounded text-[14px]"
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default AdminLiveClasses;
