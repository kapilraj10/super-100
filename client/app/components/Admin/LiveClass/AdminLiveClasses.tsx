"use client";
import React, { FC, useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import { styles } from "@/app/styles/style";
import {
  apiErrorMessage,
  useCreateMeetingMutation,
  useDeleteMeetingMutation,
  useGetMeetingsQuery,
  useUpdateMeetingMutation,
} from "@/redux/features/liveclass/meetingApi";
import { useGetAllCoursesQuery } from "@/redux/features/courses/coursesApi";
import { useGetAdminSubjectsQuery } from "@/redux/features/subjects/subjectsApi";
import { useSelector } from "react-redux";
import { useSearchParams } from "next/navigation";
import { isSuperAdmin } from "@/app/utils/roles";

type Props = {};

const DEFAULT_DURATION = 40;

const AdminLiveClasses: FC<Props> = () => {
  const { data, isLoading, refetch } = useGetMeetingsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const [createMeeting, { isLoading: creating }] = useCreateMeetingMutation();
  const [updateMeeting] = useUpdateMeetingMutation();
  const [deleteMeeting] = useDeleteMeetingMutation();
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [topic, setTopic] = useState("");
  const [description, setDescription] = useState("");
  const [startLocal, setStartLocal] = useState("");
  const [duration, setDuration] = useState(DEFAULT_DURATION);
  const { user } = useSelector((state: any) => state.auth);
  const superAdmin = isSuperAdmin(user);
  const searchParams = useSearchParams();
  const presetSubject = searchParams?.get("subject") ?? "";
  // subject admins can only schedule classes for their own subjects
  const [audience, setAudience] = useState<"free" | "courses" | "subject">(
    !superAdmin || presetSubject ? "subject" : "free"
  );
  const [courseIds, setCourseIds] = useState<string[]>([]);
  const [subjectId, setSubjectId] = useState<string>(presetSubject);
  const { data: subjectsData } = useGetAdminSubjectsQuery(undefined, {
    refetchOnMountOrArgChange: true,
  });
  const subjects: { _id: string; name: string; batches?: { name: string }[] }[] =
    subjectsData?.subjects ?? [];
  const subjectName = (id?: string | null) =>
    subjects.find((s) => s._id === id)?.name ?? "Subject";

  // batch list (and prices) is super-admin data
  const { data: coursesData } = useGetAllCoursesQuery({}, { skip: !superAdmin });
  const allCourses: { _id: string; name: string; price: number }[] =
    coursesData?.courses ?? [];
  const paidCourses = allCourses.filter((c) => Number(c.price) > 0);
  const courseName = (id: string) =>
    allCourses.find((c) => c._id === id)?.name ?? "Unknown course";

  const toggleCourse = (id: string) =>
    setCourseIds((ids) =>
      ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]
    );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim() || !startLocal) {
      toast.error("Enter a topic and start time.");
      return;
    }
    if (audience === "courses" && courseIds.length === 0) {
      toast.error("Select at least one course, or make the class free.");
      return;
    }
    if (audience === "subject" && !subjectId) {
      toast.error("Select the subject this class belongs to.");
      return;
    }
    try {
      await createMeeting({
        topic: topic.trim(),
        description: description.trim() || undefined,
        startTime: new Date(startLocal).toISOString(),
        duration,
        audience: audience === "free" ? "free" : "courses",
        courseIds: audience === "courses" ? courseIds : [],
        ...(audience === "subject" ? { subjectId } : {}),
      }).unwrap();
      toast.success("Live class created.");
      setTopic("");
      setDescription("");
      setStartLocal("");
      setDuration(DEFAULT_DURATION);
      setAudience(!superAdmin || presetSubject ? "subject" : "free");
      setCourseIds([]);
      refetch();
    } catch (error) {
      toast.error(apiErrorMessage(error, "Could not create the meeting"));
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!window.confirm(`Delete "${title}"? This also deletes it in Zoom.`)) return;
    setDeletingId(id);
    try {
      await deleteMeeting(id).unwrap();
      toast.success("Live class deleted.");
      refetch();
    } catch (error) {
      toast.error(apiErrorMessage(error, "Could not delete the meeting"));
    } finally {
      setDeletingId(null);
    }
  };

  const handleStatus = async (id: string, status: string) => {
    try {
      await updateMeeting({ id, status }).unwrap();
      toast.success("Status updated.");
      refetch();
    } catch (error) {
      toast.error(apiErrorMessage(error, "Could not update the status"));
    }
  };

  const meetings = data?.meetings ?? [];

  const formatWhen = (iso: string) =>
    new Date(iso).toLocaleString(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    });

  return (
    <div className="w-full max-w-3xl mx-auto p-4 sm:p-6">
      <h1 className={`${styles.heading3}`}>Live classes</h1>
      <p className="pb-5 text-[15px] text-black dark:text-white">
        Schedule Zoom meetings for your students. Students join inside the app;
        you start the class as the host with the Start button.
      </p>

      <form onSubmit={handleSubmit} className="space-y-4 pb-8">
        <div>
          <label className={`${styles.label}`}>Topic *</label>
          <input
            className={`${styles.input}`}
            value={topic}
            maxLength={200}
            onChange={(e) => setTopic(e.target.value)}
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
              value={startLocal}
              onChange={(e) => setStartLocal(e.target.value)}
            />
          </div>
          <div className="w-[140px]">
            <label className={`${styles.label}`}>Duration (min)</label>
            <input
              type="number"
              min={5}
              max={1440}
              className={`${styles.input}`}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
            />
          </div>
        </div>
        <div>
          <label className={`${styles.label}`}>Who can see this class? *</label>
          <div className="flex gap-6 pt-1 text-black dark:text-white flex-wrap">
            {superAdmin && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="audience"
                  checked={audience === "free"}
                  onChange={() => setAudience("free")}
                />
                Free — all students
              </label>
            )}
            {superAdmin && (
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  name="audience"
                  checked={audience === "courses"}
                  onChange={() => setAudience("courses")}
                />
                Paid courses only
              </label>
            )}
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="audience"
                checked={audience === "subject"}
                onChange={() => setAudience("subject")}
              />
              A subject — every batch that includes it
            </label>
          </div>
          {audience === "subject" && (
            <select
              className={`${styles.input} mt-3`}
              value={subjectId}
              onChange={(e) => setSubjectId(e.target.value)}
            >
              <option value="">Select a subject…</option>
              {subjects.map((s) => (
                <option key={s._id} value={s._id}>
                  {s.name}
                  {s.batches?.length ? ` (${s.batches.map((b) => b.name).join(", ")})` : ""}
                </option>
              ))}
            </select>
          )}
          {audience === "courses" && (
            <div className="mt-3 border border-surface-200 dark:border-surface-700 rounded-lg p-3 max-h-[220px] overflow-y-auto space-y-2">
              {paidCourses.length === 0 ? (
                <p className="text-[14px] text-surface-500">No paid courses yet.</p>
              ) : (
                paidCourses.map((c) => (
                  <label
                    key={c._id}
                    className="flex items-center gap-2 cursor-pointer text-black dark:text-white text-[14px]"
                  >
                    <input
                      type="checkbox"
                      checked={courseIds.includes(c._id)}
                      onChange={() => toggleCourse(c._id)}
                    />
                    <span className="flex-1">{c.name}</span>
                    <span className="text-surface-500">Rs. {c.price}</span>
                  </label>
                ))
              )}
            </div>
          )}
          <p className="text-[13px] text-surface-500 pt-2">
            Students get a notification when the class is created, 10 minutes
            before it starts, and when it starts.
          </p>
        </div>
        <input
          type="submit"
          disabled={creating}
          value={creating ? "Creating…" : "Create Meeting"}
          className={`${styles.button} cursor-pointer disabled:opacity-60`}
        />
      </form>

      <h2 className="text-[20px] font-Poppins font-semibold pb-3 text-black dark:text-white">
        Scheduled classes
      </h2>

      {isLoading ? (
        <p className="text-black dark:text-white">Loading…</p>
      ) : meetings.length === 0 ? (
        <p className="text-black dark:text-white">No live classes yet.</p>
      ) : (
        <ul className="space-y-3">
          {meetings.map((m) => (
            <li
              key={m._id}
              className="border border-surface-200 dark:border-surface-700 rounded-lg p-4 flex items-center gap-3 flex-wrap"
            >
              <div className="flex-1 min-w-[200px]">
                <p className="font-semibold text-black dark:text-white">{m.title}</p>
                <p className="text-[13px] text-surface-500">
                  {formatWhen(m.scheduledAt)} · {m.durationMinutes} min ·{" "}
                  <span
                    className={
                      m.status === "cancelled"
                        ? "text-red-500"
                        : m.status === "live"
                          ? "text-green-600"
                          : ""
                    }
                  >
                    {m.status}
                  </span>
                  {m.zoomMeetingId ? ` · Zoom ${m.zoomMeetingId}` : " · no Zoom meeting"}
                </p>
                <p className="text-[13px] text-surface-500">
                  {m.subjectId
                    ? `Subject: ${subjectName(m.subjectId)}`
                    : m.courseIds?.length
                      ? `For: ${m.courseIds.map(courseName).join(", ")}`
                      : "Free — all students"}
                </p>
              </div>
              <select
                value={m.status}
                onChange={(e) => handleStatus(m._id, e.target.value)}
                className="border rounded px-2 py-1 bg-transparent text-black dark:text-white dark:bg-surface-800"
              >
                <option value="scheduled">scheduled</option>
                <option value="live">live</option>
                <option value="completed">completed</option>
                <option value="cancelled">cancelled</option>
              </select>
              {m.hasMeeting && m.status !== "cancelled" && (
                <Link
                  href={`/meeting/${m._id}`}
                  className="bg-brand-600 text-white px-3 py-1.5 rounded text-[14px]"
                >
                  Start
                </Link>
              )}
              <button
                onClick={() => handleDelete(m._id, m.title)}
                disabled={deletingId === m._id}
                className="bg-red-500 text-white px-3 py-1.5 rounded text-[14px] disabled:opacity-60"
              >
                {deletingId === m._id ? "Deleting…" : "Delete"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default AdminLiveClasses;
