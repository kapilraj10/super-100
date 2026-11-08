"use client";
import React, { useState } from "react";
import Link from "next/link";
import toast from "react-hot-toast";
import {
  FiArrowDown,
  FiArrowLeft,
  FiArrowUp,
  FiEdit2,
  FiEye,
  FiFileText,
  FiPlus,
  FiTrash2,
  FiTv,
  FiVideo,
} from "react-icons/fi";
import { styles } from "@/app/styles/style";
import Modal from "@/app/components/ui/Modal";
import VideoUploadField, { VideoUpload } from "../Course/VideoUploadField";
import {
  Chapter,
  ContentItem,
  apiError,
  uploadSubjectFile,
  useCreateChapterMutation,
  useCreateContentMutation,
  useDeleteChapterMutation,
  useDeleteContentMutation,
  useGetAdminSubjectContentQuery,
  useReorderSubjectMutation,
  useUpdateChapterMutation,
  useUpdateContentMutation,
} from "@/redux/features/subjects/subjectsApi";

type ChapterDraft = { _id?: string; title: string; unit: string; description: string };
type ContentDraft = {
  _id?: string;
  chapterId: string;
  type: "video" | "pdf";
  title: string;
  description: string;
  videoUrl: string;
  videoPublicId?: string;
  videoLength: number;
  file?: { public_id?: string; url?: string };
  materialKind: "note" | "slide";
  isPreview: boolean;
  links: { title: string; url: string }[];
};

const move = <T,>(list: T[], from: number, to: number) => {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

const SubjectContentManager = ({ subjectId }: { subjectId: string }) => {
  const { data, isLoading, error, refetch } = useGetAdminSubjectContentQuery(subjectId, {
    refetchOnMountOrArgChange: true,
  });
  const [createChapter, { isLoading: savingChapter }] = useCreateChapterMutation();
  const [updateChapter] = useUpdateChapterMutation();
  const [deleteChapter] = useDeleteChapterMutation();
  const [createContent, { isLoading: creatingContent }] = useCreateContentMutation();
  const [updateContent, { isLoading: updatingContent }] = useUpdateContentMutation();
  const [deleteContent] = useDeleteContentMutation();
  const [reorder] = useReorderSubjectMutation();

  const [chapterDraft, setChapterDraft] = useState<ChapterDraft | null>(null);
  const [contentDraft, setContentDraft] = useState<ContentDraft | null>(null);
  const [upload, setUpload] = useState<VideoUpload | undefined>();
  const [pdfProgress, setPdfProgress] = useState<number | null>(null);

  if (isLoading) return <p className={`${styles.body} p-6`}>Loading…</p>;
  if (error) {
    const status = (error as any)?.status;
    return (
      <div className="p-6">
        <p className={styles.body}>
          {status === 403
            ? "You don't have permission to manage this subject."
            : apiError(error, "Could not load this subject.")}
        </p>
        <Link href="/admin/subjects" className="text-brand-600 text-sm font-Poppins mt-2 inline-block">
          ← Back to subjects
        </Link>
      </div>
    );
  }

  const subject = data!.subject;
  const chapters: Chapter[] = data!.chapters ?? [];
  // Subject → Unit → Chapter → Videos. Units are the chapters' unit labels.
  const units: { name: string; items: { ch: Chapter; ci: number }[] }[] = [];
  chapters.forEach((ch, ci) => {
    const name = ch.unit?.trim() ?? "";
    let unit = units.find((u) => u.name === name);
    if (!unit) units.push((unit = { name, items: [] }));
    unit.items.push({ ch, ci });
  });
  const unitNames = units.map((u) => u.name).filter(Boolean);
  const addUnit = () => {
    const name = window.prompt("Unit name (e.g. Unit 1: Cell Biology)");
    if (name?.trim()) setChapterDraft({ title: "", unit: name.trim(), description: "" });
  };
  const liveClasses: any[] = data!.liveClasses ?? [];

  const saveChapter = async () => {
    if (!chapterDraft?.title.trim()) return toast.error("Enter a chapter title");
    try {
      const body = { title: chapterDraft.title, unit: chapterDraft.unit, description: chapterDraft.description };
      if (chapterDraft._id) await updateChapter({ id: chapterDraft._id, data: body }).unwrap();
      else await createChapter({ subjectId, data: body }).unwrap();
      setChapterDraft(null);
      refetch();
    } catch (e) {
      toast.error(apiError(e, "Could not save the chapter"));
    }
  };

  const removeChapter = async (ch: Chapter) => {
    if (!window.confirm(`Delete chapter "${ch.title}" and its ${ch.contents.length} item(s)? Uploaded files are deleted too.`)) return;
    try {
      await deleteChapter(ch._id).unwrap();
      toast.success("Chapter deleted");
      refetch();
    } catch (e) {
      toast.error(apiError(e, "Could not delete the chapter"));
    }
  };

  const sameUnitNeighbour = (index: number, dir: -1 | 1) => {
    const unit = chapters[index]?.unit ?? "";
    for (let j = index + dir; j >= 0 && j < chapters.length; j += dir) {
      if ((chapters[j].unit ?? "") === unit) return j;
    }
    return -1;
  };

  const moveChapter = async (index: number, dir: -1 | 1) => {
    const target = sameUnitNeighbour(index, dir);
    if (target < 0) return;
    try {
      await reorder({ subjectId, chapters: move(chapters, index, target).map((c) => c._id) }).unwrap();
      refetch();
    } catch (e) {
      toast.error(apiError(e, "Could not reorder"));
    }
  };

  const moveContent = async (ch: Chapter, index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= ch.contents.length) return;
    try {
      await reorder({
        subjectId,
        contents: { [ch._id]: move(ch.contents, index, target).map((c) => c._id) },
      }).unwrap();
      refetch();
    } catch (e) {
      toast.error(apiError(e, "Could not reorder"));
    }
  };

  const newContent = (chapterId: string, type: "video" | "pdf"): ContentDraft => ({
    chapterId,
    type,
    title: "",
    description: "",
    videoUrl: "",
    videoLength: 0,
    materialKind: "note",
    isPreview: false,
    links: [],
  });

  const editContent = (c: ContentItem): ContentDraft => ({
    _id: c._id,
    chapterId: c.chapterId,
    type: c.type,
    title: c.title,
    description: c.description ?? "",
    videoUrl: c.videoUrl ?? "",
    videoPublicId: c.videoPublicId,
    videoLength: c.videoLength ?? 0,
    file: c.file,
    materialKind: c.materialKind ?? "note",
    isPreview: Boolean(c.isPreview),
    links: (c as any).links ?? [],
  });

  const startVideoUpload = (file: File) => {
    const { xhr, done } = uploadSubjectFile(subjectId, file, (progress) =>
      setUpload((u) => (u ? { ...u, progress } : u))
    );
    setUpload({ fileName: file.name, progress: 0, xhr });
    done
      .then((f) => {
        setContentDraft((d) => (d ? { ...d, videoUrl: f.url, videoPublicId: f.public_id } : d));
        toast.success("Video uploaded");
      })
      .catch((e) => toast.error(e.message))
      .finally(() => setUpload(undefined));
  };

  const startPdfUpload = (file: File) => {
    if (file.type !== "application/pdf") return toast.error("Choose a PDF file");
    setPdfProgress(0);
    const { done } = uploadSubjectFile(subjectId, file, setPdfProgress);
    done
      .then((f) => {
        setContentDraft((d) =>
          d ? { ...d, file: { public_id: f.public_id, url: f.url }, title: d.title || file.name.replace(/\.pdf$/i, "") } : d
        );
        toast.success("PDF uploaded");
      })
      .catch((e) => toast.error(e.message))
      .finally(() => setPdfProgress(null));
  };

  const saveContent = async () => {
    const d = contentDraft;
    if (!d) return;
    if (!d.title.trim()) return toast.error("Enter a title");
    if (d.type === "video" && !d.videoUrl) return toast.error("Upload a video or paste a link");
    if (d.type === "pdf" && !d.file?.url) return toast.error("Upload a PDF");
    if (upload || pdfProgress !== null) return toast.error("Wait for the upload to finish");
    const body: any = {
      type: d.type,
      title: d.title.trim(),
      description: d.description,
      isPreview: d.isPreview,
      chapterId: d.chapterId,
      ...(d.type === "video"
        ? {
            videoUrl: d.videoUrl,
            videoPublicId: d.videoPublicId,
            videoLength: Number(d.videoLength) || 0,
            links: d.links.filter((l) => l.url.trim()),
          }
        : { file: d.file, materialKind: d.materialKind }),
    };
    try {
      if (d._id) await updateContent({ id: d._id, data: body }).unwrap();
      else await createContent({ chapterId: d.chapterId, data: body }).unwrap();
      setContentDraft(null);
      refetch();
    } catch (e) {
      toast.error(apiError(e, "Could not save"));
    }
  };

  const removeContent = async (c: ContentItem) => {
    if (!window.confirm(`Delete "${c.title}"?`)) return;
    try {
      await deleteContent(c._id).unwrap();
      refetch();
    } catch (e) {
      toast.error(apiError(e, "Could not delete"));
    }
  };

  const iconBtn = "w-8 h-8 inline-flex items-center justify-center rounded-lg text-surface-500 hover:bg-surface-100 dark:hover:bg-surface-800 disabled:opacity-30";

  return (
    <div className="w-full max-w-5xl mx-auto p-4 sm:p-6">
      <Link href="/admin/subjects" className="inline-flex items-center gap-1 text-sm font-Poppins text-surface-500 hover:text-brand-600 mb-3">
        <FiArrowLeft /> Subjects
      </Link>
      <div className="flex items-start justify-between gap-4 flex-wrap mb-6">
        <div>
          <h1 className={styles.heading3}>{subject.name}</h1>
          {subject.description && <p className={`${styles.small} mt-1`}>{subject.description}</p>}
        </div>
        <div className="flex gap-2">
          <button className={styles["button-secondary"]} onClick={addUnit}>
            <FiPlus /> Add unit
          </button>
          <button className={styles.button} onClick={() => setChapterDraft({ title: "", unit: unitNames[unitNames.length - 1] ?? "", description: "" })}>
            <FiPlus /> Add chapter
          </button>
        </div>
      </div>

      {chapters.length === 0 && (
        <div className={`${styles.card} p-8 text-center mb-6`}>
          <p className={styles.body}>No units or chapters yet. Add a unit (e.g. Unit 1: Cell Biology), then its chapters, then upload videos and notes.</p>
        </div>
      )}

      <div className="space-y-8">
        {units.map((unit) => (
          <section key={unit.name || "_none"}>
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-Poppins font-semibold text-lg text-navy dark:text-white">
                {unit.name || "Chapters without a unit"}
              </h2>
              <button
                className={`${styles["button-ghost"]} !px-2`}
                onClick={() => setChapterDraft({ title: "", unit: unit.name, description: "" })}
              >
                <FiPlus /> Chapter
              </button>
            </div>
            <div className="space-y-4 pl-0 sm:pl-4 sm:border-l-2 border-brand-100 dark:border-brand-900">
        {unit.items.map(({ ch, ci }) => (
          <div key={ch._id} className={`${styles.card} overflow-hidden`}>
            <div className="flex items-center gap-2 px-4 py-3 border-b border-surface-100 dark:border-surface-800 bg-surface-50/60 dark:bg-surface-800/30">
              <div className="flex flex-col">
                <button className={iconBtn} disabled={sameUnitNeighbour(ci, -1) < 0} onClick={() => moveChapter(ci, -1)} aria-label="Move chapter up"><FiArrowUp /></button>
                <button className={iconBtn} disabled={sameUnitNeighbour(ci, 1) < 0} onClick={() => moveChapter(ci, 1)} aria-label="Move chapter down"><FiArrowDown /></button>
              </div>
              <div className="flex-1 min-w-0">
                {ch.unit && <p className="text-[11px] uppercase tracking-wider text-surface-400 font-Poppins">{ch.unit}</p>}
                <p className="font-Poppins font-semibold text-navy dark:text-white truncate">{ch.title}</p>
              </div>
              <button className={`${styles["button-ghost"]} !px-2`} onClick={() => setContentDraft(newContent(ch._id, "video"))}>
                <FiVideo /> <span className="hidden sm:inline">Video</span>
              </button>
              <button className={`${styles["button-ghost"]} !px-2`} onClick={() => setContentDraft(newContent(ch._id, "pdf"))}>
                <FiFileText /> <span className="hidden sm:inline">PDF</span>
              </button>
              <button className={iconBtn} aria-label="Edit chapter" onClick={() => setChapterDraft({ _id: ch._id, title: ch.title, unit: ch.unit ?? "", description: ch.description ?? "" })}>
                <FiEdit2 />
              </button>
              <button className={`${iconBtn} !text-red-600`} aria-label="Delete chapter" onClick={() => removeChapter(ch)}>
                <FiTrash2 />
              </button>
            </div>
            {ch.contents.length === 0 ? (
              <p className="px-4 py-4 text-sm text-surface-400 font-Poppins">Empty — add a video or a PDF.</p>
            ) : (
              <ul>
                {ch.contents.map((c, i) => (
                  <li key={c._id} className="flex items-center gap-2 px-4 py-2.5 border-b last:border-b-0 border-surface-100 dark:border-surface-800">
                    <div className="flex">
                      <button className={iconBtn} disabled={i === 0} onClick={() => moveContent(ch, i, -1)} aria-label="Move up"><FiArrowUp size={14} /></button>
                      <button className={iconBtn} disabled={i === ch.contents.length - 1} onClick={() => moveContent(ch, i, 1)} aria-label="Move down"><FiArrowDown size={14} /></button>
                    </div>
                    <span className={c.type === "video" ? "text-brand-600" : "text-emerald-600"}>
                      {c.type === "video" ? <FiVideo /> : <FiFileText />}
                    </span>
                    <span className="flex-1 min-w-0 text-sm font-Poppins text-surface-800 dark:text-surface-200 truncate">
                      {c.title}
                      {c.type === "pdf" && <span className="text-surface-400"> · {c.materialKind === "slide" ? "slides" : "notes"}</span>}
                      {c.type === "video" && c.videoLength ? <span className="text-surface-400"> · {c.videoLength} min</span> : null}
                    </span>
                    {c.isPreview && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300 font-Poppins flex items-center gap-1">
                        <FiEye size={11} /> Free preview
                      </span>
                    )}
                    <button className={iconBtn} aria-label="Edit" onClick={() => setContentDraft(editContent(c))}><FiEdit2 size={14} /></button>
                    <button className={`${iconBtn} !text-red-600`} aria-label="Delete" onClick={() => removeContent(c)}><FiTrash2 size={14} /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
            </div>
          </section>
        ))}
      </div>

      {/* live classes of this subject */}
      <div className="mt-10">
        <div className="flex items-center justify-between mb-3">
          <h2 className={styles.heading4}>Live classes</h2>
          <Link href={`/admin/live-classes?subject=${subjectId}`} className={`${styles["button-secondary"]} !px-4 !py-2`}>
            <FiTv /> Schedule
          </Link>
        </div>
        {liveClasses.length === 0 ? (
          <p className={styles.small}>No live classes for this subject yet.</p>
        ) : (
          <ul className="space-y-2">
            {liveClasses.map((lc) => (
              <li key={lc._id} className={`${styles.card} px-4 py-3 flex items-center gap-3`}>
                <FiTv className="text-brand-600" />
                <span className="flex-1 text-sm font-Poppins text-surface-800 dark:text-surface-200">
                  {lc.title}
                  <span className="text-surface-400"> · {new Date(lc.scheduledAt).toLocaleString()} · {lc.status}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <Modal open={!!chapterDraft} onClose={() => setChapterDraft(null)} title={chapterDraft?._id ? "Edit chapter" : "New chapter"} maxWidth="lg">
        {chapterDraft && (
          <div className="space-y-4">
            <div>
              <label className={styles.label}>Title *</label>
              <input className={styles.input} value={chapterDraft.title} maxLength={200} placeholder="e.g. Chapter 1: The Cell"
                onChange={(e) => setChapterDraft({ ...chapterDraft, title: e.target.value })} />
            </div>
            <div>
              <label className={styles.label}>Unit</label>
              <input className={styles.input} value={chapterDraft.unit} maxLength={200} placeholder="e.g. Unit 1: Cell Biology"
                list="subject-units"
                onChange={(e) => setChapterDraft({ ...chapterDraft, unit: e.target.value })} />
              <datalist id="subject-units">
                {unitNames.map((u) => <option key={u} value={u} />)}
              </datalist>
            </div>
            <div>
              <label className={styles.label}>Description</label>
              <textarea className={`${styles.input} !h-20 py-2`} value={chapterDraft.description}
                onChange={(e) => setChapterDraft({ ...chapterDraft, description: e.target.value })} />
            </div>
            <div className="flex justify-end gap-2">
              <button className={styles["button-secondary"]} onClick={() => setChapterDraft(null)}>Cancel</button>
              <button className={styles.button} disabled={savingChapter} onClick={saveChapter}>Save</button>
            </div>
          </div>
        )}
      </Modal>

      <Modal
        open={!!contentDraft}
        onClose={() => !upload && setContentDraft(null)}
        title={`${contentDraft?._id ? "Edit" : "Add"} ${contentDraft?.type === "pdf" ? "PDF" : "video"}`}
        maxWidth="xl"
      >
        {contentDraft && (
          <div className="space-y-4">
            <div>
              <label className={styles.label}>Title *</label>
              <input className={styles.input} value={contentDraft.title} maxLength={300}
                onChange={(e) => setContentDraft({ ...contentDraft, title: e.target.value })} />
            </div>
            {contentDraft._id && (
              <div>
                <label className={styles.label}>Chapter</label>
                <select className={styles.input} value={contentDraft.chapterId}
                  onChange={(e) => setContentDraft({ ...contentDraft, chapterId: e.target.value })}>
                  {chapters.map((c) => <option key={c._id} value={c._id}>{c.title}</option>)}
                </select>
              </div>
            )}
            {contentDraft.type === "video" ? (
              <>
                <VideoUploadField
                  label="Video *"
                  videoUrl={contentDraft.videoUrl}
                  upload={upload}
                  onUploadFile={startVideoUpload}
                  onCancelUpload={() => {
                    upload?.xhr.abort();
                    setUpload(undefined);
                  }}
                  onLinkChange={(url) => setContentDraft((d) => (d ? { ...d, videoUrl: url, videoPublicId: undefined } : d))}
                  onDurationDetected={(minutes) => setContentDraft((d) => (d ? { ...d, videoLength: minutes } : d))}
                />
                <div>
                  <label className={styles.label}>Links (optional)</label>
                  <div className="space-y-2 mt-1">
                    {contentDraft.links.map((link, li) => (
                      <div key={li} className="flex gap-2">
                        <input className={styles.input} placeholder="Link title" value={link.title}
                          onChange={(e) => setContentDraft({ ...contentDraft, links: contentDraft.links.map((l, k) => (k === li ? { ...l, title: e.target.value } : l)) })} />
                        <input className={styles.input} placeholder="https://…" value={link.url}
                          onChange={(e) => setContentDraft({ ...contentDraft, links: contentDraft.links.map((l, k) => (k === li ? { ...l, url: e.target.value } : l)) })} />
                        <button type="button" className="text-red-600 px-2" aria-label="Remove link"
                          onClick={() => setContentDraft({ ...contentDraft, links: contentDraft.links.filter((_, k) => k !== li) })}>
                          <FiTrash2 />
                        </button>
                      </div>
                    ))}
                    <button type="button" className={`${styles["button-ghost"]} !px-2`}
                      onClick={() => setContentDraft({ ...contentDraft, links: [...contentDraft.links, { title: "", url: "" }] })}>
                      <FiPlus /> Add link
                    </button>
                  </div>
                </div>
                <div className="w-40">
                  <label className={styles.label}>Length (minutes)</label>
                  <input type="number" min={0} className={styles.input} value={contentDraft.videoLength}
                    onChange={(e) => setContentDraft({ ...contentDraft, videoLength: Number(e.target.value) })} />
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className={styles.label}>PDF file *</label>
                  <div className="flex items-center gap-3 mt-1 flex-wrap">
                    <input type="file" accept="application/pdf" className="text-sm font-Poppins text-surface-600 dark:text-surface-300"
                      onChange={(e) => e.target.files?.[0] && startPdfUpload(e.target.files[0])} />
                    {pdfProgress !== null && <span className="text-sm font-Poppins text-brand-600">Uploading {pdfProgress}%</span>}
                    {contentDraft.file?.url && pdfProgress === null && (
                      <a href={contentDraft.file.url} target="_blank" rel="noreferrer" className="text-sm text-brand-600 font-Poppins underline">
                        Current file
                      </a>
                    )}
                  </div>
                </div>
                <div>
                  <label className={styles.label}>Type</label>
                  <select className={styles.input} value={contentDraft.materialKind}
                    onChange={(e) => setContentDraft({ ...contentDraft, materialKind: e.target.value as any })}>
                    <option value="note">Notes</option>
                    <option value="slide">Slides</option>
                  </select>
                </div>
              </>
            )}
            <div>
              <label className={styles.label}>Description</label>
              <textarea className={`${styles.input} !h-20 py-2`} value={contentDraft.description}
                onChange={(e) => setContentDraft({ ...contentDraft, description: e.target.value })} />
            </div>
            <label className="flex items-center gap-2 text-sm font-Poppins text-surface-700 dark:text-surface-300">
              <input type="checkbox" checked={contentDraft.isPreview}
                onChange={(e) => setContentDraft({ ...contentDraft, isPreview: e.target.checked })} />
              Free preview (visible without buying the batch)
            </label>
            <div className="flex justify-end gap-2">
              <button className={styles["button-secondary"]} disabled={!!upload} onClick={() => setContentDraft(null)}>Cancel</button>
              <button className={styles.button} disabled={creatingContent || updatingContent || !!upload || pdfProgress !== null} onClick={saveContent}>
                {creatingContent || updatingContent ? "Saving…" : "Save"}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

export default SubjectContentManager;
