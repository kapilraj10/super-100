"use client";
import React, { useState } from "react";
import Link from "next/link";
import { FiArrowLeft, FiFileText, FiLock, FiPlay, FiTv } from "react-icons/fi";
import Header from "../Header";
import Footer from "../Footer";
import Heading from "@/app/utils/Heading";
import { Skeleton } from "../ui/Skeleton";
import CoursePlayer from "@/app/utils/CoursePlayer";
import { useGetBatchSubjectContentQuery } from "@/redux/features/subjects/subjectsApi";

// a subject inside a batch: chapters → videos, notes and live classes.
// The backend decides what is unlocked; locked items come without URLs.
const BatchSubjectPage = ({ batchId, subjectId }: { batchId: string; subjectId: string }) => {
  const [route, setRoute] = useState("Login");
  const [open, setOpen] = useState(false);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const { data, isLoading, error } = useGetBatchSubjectContentQuery(
    { batchId, subjectId },
    { refetchOnMountOrArgChange: true }
  );

  const chapters: any[] = data?.chapters ?? [];
  const liveClasses: any[] = data?.liveClasses ?? [];
  const unlocked = Boolean(data?.unlocked);

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Heading
        title={data?.subject?.name ? `${data.subject.name} · ${data.batch?.name}` : "Subject"}
        description="Chapters, videos, notes and live classes."
        keywords="Super 100"
      />
      <Header route={route} setRoute={setRoute} open={open} setOpen={setOpen} activeItem={1} />
      <main className="container-main py-8 max-w-4xl">
        <Link href={`/course/${batchId}`} className="inline-flex items-center gap-1 text-sm font-Poppins text-surface-500 hover:text-brand-600 mb-4">
          <FiArrowLeft /> {data?.batch?.name ?? "Back to batch"}
        </Link>

        {isLoading ? (
          <div className="space-y-3">
            <Skeleton className="h-10 w-72" />
            <Skeleton className="h-32 w-full rounded-2xl" />
            <Skeleton className="h-32 w-full rounded-2xl" />
          </div>
        ) : error ? (
          <p className="font-Poppins text-surface-600 dark:text-surface-300">
            {(error as any)?.data?.message ?? "Could not load this subject."}
          </p>
        ) : (
          <>
            <h1 className="text-3xl font-bold font-Josefin text-navy dark:text-white">{data.subject.name}</h1>
            {data.subject.description && (
              <p className="mt-2 text-surface-500 dark:text-surface-400 font-Poppins">{data.subject.description}</p>
            )}

            {!unlocked && (
              <div className="mt-5 flex items-center gap-3 flex-wrap rounded-2xl border border-brand-200 dark:border-brand-900 bg-brand-50/60 dark:bg-brand-950/30 px-4 py-3">
                <FiLock className="text-brand-600" />
                <p className="flex-1 text-sm font-Poppins text-surface-700 dark:text-surface-200">
                  This subject is part of <b>{data.batch.name}</b>. Buy the batch to unlock every chapter.
                </p>
                <Link href={`/course/${batchId}`} className="h-10 px-4 inline-flex items-center rounded-xl bg-brand-600 text-white text-sm font-semibold font-Poppins">
                  Get the batch · Rs. {data.batch.price}
                </Link>
              </div>
            )}

            <div className="mt-6 space-y-4">
              {chapters.length === 0 && (
                <p className="text-sm text-surface-400 font-Poppins">No chapters have been added yet.</p>
              )}
              {chapters.map((ch) => (
                <section key={ch._id} className="rounded-2xl border border-surface-100 dark:border-surface-800 overflow-hidden">
                  <div className="px-4 py-3 bg-surface-50/70 dark:bg-surface-800/40">
                    {ch.unit && <p className="text-[11px] uppercase tracking-wider text-surface-400 font-Poppins">{ch.unit}</p>}
                    <h2 className="font-semibold font-Poppins text-navy dark:text-white">{ch.title}</h2>
                  </div>
                  <ul>
                    {ch.contents.map((c: any) => {
                      const locked = c.locked;
                      const icon = c.type === "video" ? <FiPlay /> : <FiFileText />;
                      const label = (
                        <>
                          <span className={locked ? "text-surface-400" : c.type === "video" ? "text-brand-600" : "text-emerald-600"}>
                            {locked ? <FiLock /> : icon}
                          </span>
                          <span className="flex-1 min-w-0 text-sm font-Poppins text-surface-800 dark:text-surface-200 truncate">
                            {c.title}
                            {c.type === "video" && c.videoLength ? <span className="text-surface-400"> · {c.videoLength} min</span> : null}
                            {c.type === "pdf" && <span className="text-surface-400"> · {c.materialKind === "slide" ? "slides" : "notes"}</span>}
                          </span>
                          {c.isPreview && !unlocked && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 font-Poppins">
                              Free preview
                            </span>
                          )}
                        </>
                      );
                      const row = "flex items-center gap-3 px-4 py-3 border-t border-surface-100 dark:border-surface-800";
                      if (locked) return <li key={c._id} className={`${row} cursor-not-allowed`}>{label}</li>;
                      if (c.type === "pdf") {
                        return (
                          <li key={c._id}>
                            <a href={c.file?.url} target="_blank" rel="noreferrer" className={`${row} hover:bg-surface-50 dark:hover:bg-surface-800/50`}>
                              {label}
                            </a>
                          </li>
                        );
                      }
                      // unlocked videos play in the course player (progress, Q&A);
                      // free previews of a locked batch play inline here
                      if (!unlocked) {
                        return (
                          <li key={c._id}>
                            <button
                              type="button"
                              onClick={() => setPreviewId(previewId === c._id ? null : c._id)}
                              className={`${row} w-full text-left hover:bg-surface-50 dark:hover:bg-surface-800/50`}
                            >
                              {label}
                            </button>
                            {previewId === c._id && (
                              <div className="px-4 pb-4">
                                <CoursePlayer videoUrl={c.videoUrl} title={c.title} courseId={batchId} contentId={c._id} />
                              </div>
                            )}
                          </li>
                        );
                      }
                      return (
                        <li key={c._id}>
                          <Link
                            href={`/course-access/${batchId}?lesson=${c._id}`}
                            className={`${row} hover:bg-surface-50 dark:hover:bg-surface-800/50`}
                          >
                            {label}
                          </Link>
                        </li>
                      );
                    })}
                    {ch.contents.length === 0 && (
                      <li className="px-4 py-3 border-t border-surface-100 dark:border-surface-800 text-sm text-surface-400 font-Poppins">Coming soon</li>
                    )}
                  </ul>
                </section>
              ))}
            </div>

            {liveClasses.length > 0 && (
              <div className="mt-8">
                <h2 className="text-xl font-bold text-navy dark:text-white font-Poppins mb-3">Live classes</h2>
                <ul className="space-y-2">
                  {liveClasses.map((lc) => (
                    <li key={lc._id} className="flex items-center gap-3 rounded-2xl border border-surface-100 dark:border-surface-800 px-4 py-3">
                      {lc.locked ? <FiLock className="text-surface-400" /> : <FiTv className="text-brand-600" />}
                      <span className="flex-1 text-sm font-Poppins text-surface-800 dark:text-surface-200">
                        {lc.title}
                        <span className="text-surface-400"> · {new Date(lc.scheduledAt).toLocaleString()} · {lc.status}</span>
                      </span>
                      {!lc.locked && lc.hasMeeting && lc.status !== "completed" && lc.status !== "cancelled" && (
                        <Link href={`/meeting/${lc._id}`} className="text-sm font-semibold font-Poppins text-brand-600">
                          {lc.status === "live" ? "Join Live" : "Join"}
                        </Link>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default BatchSubjectPage;
