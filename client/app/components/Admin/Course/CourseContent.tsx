import { styles } from "@/app/styles/style";
import React, { FC, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "react-hot-toast";
import { AiOutlineDelete, AiOutlinePlusCircle } from "react-icons/ai";
import { BsLink45Deg } from "react-icons/bs";
import { MdOutlineKeyboardArrowDown } from "react-icons/md";
import VideoUploadField, {
  uploadVideoFile,
  type VideoUpload,
} from "./VideoUploadField";
import {
  uploadViaR2Multipart,
  type UploadTask,
} from "@/app/utils/r2MultipartUpload";

// Course content is organised as Subject → Unit → Chapter → Videos
// (e.g. CEE MBBS → Biology → Unit 1: Cell Biology → Chapter 1: Cell → videos).
// The wizard still edits the flat `courseContentData` list the backend stores;
// every video carries its subject/unit/chapter and the tree below is derived
// from it. A subject/unit/chapter exists as long as it holds at least one video.

type Props = {
  active: number;
  setActive: (active: number) => void;
  courseContentData: any;
  setCourseContentData: React.Dispatch<React.SetStateAction<any[]>>;
  handleSubmit: any;
  slides: any[];
  setSlides: React.Dispatch<React.SetStateAction<any[]>>;
  notes: any[];
  setNotes: React.Dispatch<React.SetStateAction<any[]>>;
  // subject name → price inputs; the course price is their total
  subjectPrices: SubjectPriceMap;
  setSubjectPrices: React.Dispatch<React.SetStateAction<SubjectPriceMap>>;
};

export type SubjectPriceMap = Record<
  string,
  { price: string; estimatedPrice: string }
>;

// ordered [{ subject, price, estimatedPrice }] for the API, one per subject
export const subjectPricesPayload = (items: any[], prices: SubjectPriceMap) => {
  const names: string[] = [];
  items.forEach((it) => {
    const name = String(it.subject ?? "").trim();
    if (name && !names.includes(name)) names.push(name);
  });
  return names.map((name) => ({
    subject: name,
    price: Number(prices[name]?.price) || 0,
    ...(Number(prices[name]?.estimatedPrice) > 0
      ? { estimatedPrice: Number(prices[name]?.estimatedPrice) }
      : {}),
  }));
};

type Located = { item: any; index: number };
type ChapterNode = { name: string; videos: Located[] };
type UnitNode = { name: string; chapters: ChapterNode[] };
type SubjectNode = { name: string; units: UnitNode[] };

const newKey = () => Math.random().toString(36).slice(2, 10);
const keyOf = (item: any, index: number) =>
  String(item?._id ?? item?._key ?? index);

export const emptyVideo = (subject = "", unit = "", chapter = "") => ({
  _key: newKey(),
  subject,
  unit,
  chapter,
  videoSection: chapter,
  videoUrl: "",
  title: "",
  description: "",
  videoLength: "",
  links: [{ title: "", url: "" }],
  suggestion: "",
});

// first-appearance order at every level
const buildTree = (items: any[]): SubjectNode[] => {
  const subjects: SubjectNode[] = [];
  items.forEach((item, index) => {
    const s = item.subject ?? "";
    const u = item.unit ?? "";
    const c = item.chapter ?? "";
    let subject = subjects.find((x) => x.name === s);
    if (!subject) subjects.push((subject = { name: s, units: [] }));
    let unit = subject.units.find((x) => x.name === u);
    if (!unit) subject.units.push((unit = { name: u, chapters: [] }));
    let chapter = unit.chapters.find((x) => x.name === c);
    if (!chapter) unit.chapters.push((chapter = { name: c, videos: [] }));
    chapter.videos.push({ item, index });
  });
  return subjects;
};

const CourseContent: FC<Props> = ({
  courseContentData,
  setCourseContentData,
  active,
  setActive,
  handleSubmit: handlleCourseSubmit,
  slides,
  setSlides,
  notes,
  setNotes,
  subjectPrices,
  setSubjectPrices,
}) => {
  const items: any[] = useMemo(
    () => courseContentData ?? [],
    [courseContentData]
  );
  const tree = useMemo(() => buildTree(items), [items]);

  // in-flight video uploads by video key; kept here (not in VideoFields) so an
  // upload survives its card being collapsed
  const [uploads, setUploads] = useState<Record<string, VideoUpload>>({});
  const uploadsRef = useRef(uploads);
  uploadsRef.current = uploads;

  // collapsed subjects/units/chapters and expanded videos, by key
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [openVideos, setOpenVideos] = useState<Set<string>>(
    () =>
      new Set(
        items
          .map((it, i) => (!it.title || !it.videoUrl ? keyOf(it, i) : ""))
          .filter(Boolean)
      )
  );

  const toggle = (
    set: Set<string>,
    setter: (s: Set<string>) => void,
    key: string
  ) => {
    const next = new Set(set);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setter(next);
  };

  const updateAt = (index: number, patch: any) =>
    setCourseContentData(
      items.map((it, i) => (i === index ? { ...it, ...patch } : it))
    );

  // insert right after the last video matching `match`, so groups stay contiguous
  const insertAfter = (match: (it: any) => boolean, video: any) => {
    let at = -1;
    items.forEach((it, i) => {
      if (match(it)) at = i;
    });
    const next = [...items];
    next.splice(at === -1 ? next.length : at + 1, 0, video);
    setCourseContentData(next);
    setOpenVideos(new Set(openVideos).add(video._key));
  };

  const rename = (
    match: (it: any) => boolean,
    field: "subject" | "unit" | "chapter",
    value: string,
    from?: string
  ) => {
    // a subject's price follows it when the subject is renamed
    if (field === "subject" && from !== undefined && from !== value) {
      setSubjectPrices((prev) => {
        if (!prev[from] || prev[value]) return prev;
        const { [from]: moved, ...rest } = prev;
        return { ...rest, [value]: moved };
      });
    }
    setCourseContentData(
      items.map((it) =>
        match(it)
          ? {
              ...it,
              [field]: value,
              ...(field === "chapter" ? { videoSection: value } : {}),
            }
          : it
      )
    );
  };

  const setSubjectPrice = (
    name: string,
    patch: Partial<{ price: string; estimatedPrice: string }>
  ) =>
    setSubjectPrices((prev) => ({
      ...prev,
      [name]: {
        price: prev[name]?.price ?? "",
        estimatedPrice: prev[name]?.estimatedPrice ?? "",
        ...patch,
      },
    }));

  const totalPrice = tree.reduce(
    (sum, s) => sum + (Number(subjectPrices[s.name]?.price) || 0),
    0
  );
  const totalOriginal = tree.reduce(
    (sum, s) =>
      sum +
      (Number(subjectPrices[s.name]?.estimatedPrice) ||
        Number(subjectPrices[s.name]?.price) ||
        0),
    0
  );

  const removeWhere = (match: (it: any) => boolean, label: string) => {
    const next = items.filter((it) => !match(it));
    if (next.length === 0) {
      toast.error("A course needs at least one video.");
      return;
    }
    if (!window.confirm(`Delete this ${label} and all videos inside it?`)) return;
    setCourseContentData(next);
  };

  const inSubject = (s: string) => (it: any) => (it.subject ?? "") === s;
  const inUnit = (s: string, u: string) => (it: any) =>
    inSubject(s)(it) && (it.unit ?? "") === u;
  const inChapter = (s: string, u: string, c: string) => (it: any) =>
    inUnit(s, u)(it) && (it.chapter ?? "") === c;

  const addSubject = () => {
    const n = tree.length + 1;
    const video = emptyVideo(`Subject ${n}`, "Unit 1", "Chapter 1");
    setCourseContentData([...items, video]);
    setOpenVideos(new Set(openVideos).add(video._key));
  };

  const addUnit = (subject: SubjectNode) =>
    insertAfter(
      inSubject(subject.name),
      emptyVideo(subject.name, `Unit ${subject.units.length + 1}`, "Chapter 1")
    );

  const addChapter = (subject: SubjectNode, unit: UnitNode) =>
    insertAfter(
      inUnit(subject.name, unit.name),
      emptyVideo(subject.name, unit.name, `Chapter ${unit.chapters.length + 1}`)
    );

  const addVideo = (subject: SubjectNode, unit: UnitNode, chapter: ChapterNode) =>
    insertAfter(
      inChapter(subject.name, unit.name, chapter.name),
      emptyVideo(subject.name, unit.name, chapter.name)
    );

  const removeVideo = (index: number) => {
    if (items.length <= 1) {
      toast.error("A course needs at least one video.");
      return;
    }
    setCourseContentData(items.filter((_, i) => i !== index));
  };

  const startVideoUpload = (vKey: string, file: File) => {
    if (!file.type.startsWith("video/")) {
      toast.error("Please choose a video file.");
      return;
    }
    uploadsRef.current[vKey]?.xhr.abort();
    const setProgress = (progress: number) =>
      setUploads((u) => (u[vKey] ? { ...u, [vKey]: { ...u[vKey], progress } } : u));
    const { xhr, done } = uploadVideoFile(file, setProgress);
    setUploads((u) => ({ ...u, [vKey]: { fileName: file.name, progress: 0, xhr } }));
    done
      .then((url) => {
        // the list may have changed during a long upload — patch the latest
        // state by key rather than a stale index
        setCourseContentData((prev) =>
          (prev ?? []).map((it, i) =>
            keyOf(it, i) === vKey ? { ...it, videoUrl: url } : it
          )
        );
        toast.success(`${file.name} uploaded`);
      })
      .catch((err: Error) => {
        if (err.message !== "Upload cancelled") toast.error(err.message);
      })
      .finally(() =>
        setUploads((u) => {
          if (u[vKey]?.xhr !== xhr) return u;
          const { [vKey]: _, ...rest } = u;
          return rest;
        })
      );
  };

  const cancelVideoUpload = (vKey: string) => uploadsRef.current[vKey]?.xhr.abort();

  const updateLink = (index: number, linkIndex: number, patch: any) => {
    const links = (items[index].links ?? []).map((l: any, i: number) =>
      i === linkIndex ? { ...l, ...patch } : l
    );
    updateAt(index, { links });
  };

  const validate = (): string | null => {
    if (Object.keys(uploads).length > 0)
      return "Please wait for the video uploads to finish";
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const where = `video ${i + 1}${it.title ? ` (“${it.title}”)` : ""}`;
      if (!String(it.subject ?? "").trim()) return `Subject name is missing for ${where}`;
      if (!String(it.unit ?? "").trim()) return `Unit name is missing for ${where}`;
      if (!String(it.chapter ?? "").trim()) return `Chapter name is missing for ${where}`;
      if (!String(it.title ?? "").trim()) return `Title is missing for ${where}`;
      if (!String(it.videoUrl ?? "").trim()) return `Upload a video for ${where}`;
    }
    for (const subject of tree) {
      const price = subjectPrices[subject.name]?.price;
      if (price === undefined || String(price).trim() === "")
        return `Set a price for “${subject.name}” (use 0 for free)`;
      if (Number(price) < 0) return `Price for “${subject.name}” can't be negative`;
    }
    const names = tree.map((s) => s.name.trim());
    if (new Set(names).size !== names.length)
      return "Two subjects have the same name — rename one";
    return null;
  };

  const handleOptions = () => {
    const problem = validate();
    if (problem) {
      toast.error(problem);
      return;
    }
    setActive(active + 1);
    handlleCourseSubmit();
  };

  const headerInput =
    "bg-transparent outline-none font-Poppins dark:text-white text-black w-full min-w-0";
  const addBtn =
    "flex items-center text-[15px] text-brand-600 cursor-pointer select-none";
  const caret = (isCollapsed: boolean) => (
    <MdOutlineKeyboardArrowDown
      className="dark:text-white text-black text-[22px] shrink-0 cursor-pointer"
      style={{ transform: isCollapsed ? "rotate(-90deg)" : "none" }}
    />
  );

  return (
    <div className="w-[80%] m-auto mt-24 p-3">
      <p className="text-[14px] font-Poppins dark:text-white/70 text-black/60 mb-6">
        Organise videos as <b>Subject → Unit → Chapter → Videos</b> — e.g.
        Biology → Unit 1: Cell Biology → Chapter 1: The Cell. Upload a video
        file for every lesson.
      </p>

      {tree.map((subject, sIdx) => {
        const sKey = `s:${subject.name}`;
        const sCollapsed = collapsed.has(sKey);
        const videoCount = subject.units.reduce(
          (n, u) => n + u.chapters.reduce((m, c) => m + c.videos.length, 0),
          0
        );
        return (
          <div
            key={`subject-${sIdx}`}
            className="w-full rounded-xl border border-brand-600/40 p-4 mb-6 bg-[#cdc8c817]"
          >
            {/* subject header */}
            <div className="flex items-center gap-3">
              <span onClick={() => toggle(collapsed, setCollapsed, sKey)}>
                {caret(sCollapsed)}
              </span>
              <span className="text-[12px] uppercase tracking-wider text-brand-600 shrink-0">
                Subject
              </span>
              <input
                className={`${headerInput} text-[22px] font-semibold`}
                placeholder="e.g. Biology"
                value={subject.name}
                onChange={(e) =>
                  rename(
                    inSubject(subject.name),
                    "subject",
                    e.target.value,
                    subject.name
                  )
                }
              />
              <span className="text-[12px] dark:text-white/60 text-black/50 shrink-0">
                {videoCount} video{videoCount === 1 ? "" : "s"}
              </span>
              <label className="flex items-center gap-1 shrink-0 text-[13px] dark:text-white text-black">
                Rs.
                <input
                  type="number"
                  min={0}
                  placeholder="Price"
                  title="Subject price (0 = free)"
                  className="w-[90px] h-[32px] px-2 rounded border border-brand-600/50 bg-transparent outline-none"
                  value={subjectPrices[subject.name]?.price ?? ""}
                  onChange={(e) =>
                    setSubjectPrice(subject.name, { price: e.target.value })
                  }
                />
              </label>
              <input
                type="number"
                min={0}
                placeholder="Original"
                title="Original price before discount (optional)"
                className="w-[90px] h-[32px] px-2 rounded border border-[#00000026] dark:border-white/30 bg-transparent outline-none text-[13px] dark:text-white text-black shrink-0"
                value={subjectPrices[subject.name]?.estimatedPrice ?? ""}
                onChange={(e) =>
                  setSubjectPrice(subject.name, {
                    estimatedPrice: e.target.value,
                  })
                }
              />
              <AiOutlineDelete
                className="dark:text-white text-black text-[20px] cursor-pointer shrink-0"
                title="Delete subject"
                onClick={() => removeWhere(inSubject(subject.name), "subject")}
              />
            </div>

            {!sCollapsed && (
              <div className="mt-4 pl-4 border-l-2 border-brand-600/30">
                {subject.units.map((unit, uIdx) => {
                  const uKey = `${sKey}|u:${unit.name}`;
                  const uCollapsed = collapsed.has(uKey);
                  return (
                    <div key={`unit-${uIdx}`} className="mb-5">
                      {/* unit header */}
                      <div className="flex items-center gap-3">
                        <span onClick={() => toggle(collapsed, setCollapsed, uKey)}>
                          {caret(uCollapsed)}
                        </span>
                        <span className="text-[11px] uppercase tracking-wider dark:text-white/60 text-black/50 shrink-0">
                          Unit
                        </span>
                        <input
                          className={`${headerInput} text-[18px] font-medium`}
                          placeholder="e.g. Unit 1: Cell Biology"
                          value={unit.name}
                          onChange={(e) =>
                            rename(
                              inUnit(subject.name, unit.name),
                              "unit",
                              e.target.value
                            )
                          }
                        />
                        <AiOutlineDelete
                          className="dark:text-white text-black text-[18px] cursor-pointer shrink-0"
                          title="Delete unit"
                          onClick={() =>
                            removeWhere(inUnit(subject.name, unit.name), "unit")
                          }
                        />
                      </div>

                      {!uCollapsed && (
                        <div className="mt-3 pl-4 border-l border-dashed dark:border-white/20 border-black/20">
                          {unit.chapters.map((chapter, cIdx) => {
                            const cKey = `${uKey}|c:${chapter.name}`;
                            const cCollapsed = collapsed.has(cKey);
                            return (
                              <div key={`chapter-${cIdx}`} className="mb-4">
                                {/* chapter header */}
                                <div className="flex items-center gap-3">
                                  <span
                                    onClick={() =>
                                      toggle(collapsed, setCollapsed, cKey)
                                    }
                                  >
                                    {caret(cCollapsed)}
                                  </span>
                                  <span className="text-[11px] uppercase tracking-wider dark:text-white/60 text-black/50 shrink-0">
                                    Chapter
                                  </span>
                                  <input
                                    className={`${headerInput} text-[16px]`}
                                    placeholder="e.g. Chapter 1: The Cell"
                                    value={chapter.name}
                                    onChange={(e) =>
                                      rename(
                                        inChapter(subject.name, unit.name, chapter.name),
                                        "chapter",
                                        e.target.value
                                      )
                                    }
                                  />
                                  <AiOutlineDelete
                                    className="dark:text-white text-black text-[18px] cursor-pointer shrink-0"
                                    title="Delete chapter"
                                    onClick={() =>
                                      removeWhere(
                                        inChapter(subject.name, unit.name, chapter.name),
                                        "chapter"
                                      )
                                    }
                                  />
                                </div>

                                {!cCollapsed && (
                                  <div className="mt-2 pl-4">
                                    {chapter.videos.map(({ item, index }, vIdx) => {
                                      const vKey = keyOf(item, index);
                                      const open = openVideos.has(vKey);
                                      return (
                                        <div
                                          key={vKey}
                                          className="rounded-lg dark:bg-white/5 bg-white p-3 mb-2 border dark:border-white/10 border-black/10"
                                        >
                                          <div className="flex items-center justify-between gap-3">
                                            <p
                                              className="font-Poppins dark:text-white text-black text-[15px] cursor-pointer truncate flex-1"
                                              onClick={() =>
                                                toggle(openVideos, setOpenVideos, vKey)
                                              }
                                            >
                                              ▶ {vIdx + 1}. {item.title || "Untitled video"}
                                            </p>
                                            <AiOutlineDelete
                                              className="dark:text-white text-black text-[18px] cursor-pointer shrink-0"
                                              title="Delete video"
                                              onClick={() => removeVideo(index)}
                                            />
                                            <span
                                              onClick={() =>
                                                toggle(openVideos, setOpenVideos, vKey)
                                              }
                                            >
                                              {caret(!open)}
                                            </span>
                                          </div>

                                          {open && (
                                            <VideoFields
                                              item={item}
                                              upload={uploads[vKey]}
                                              onUploadFile={(file) =>
                                                startVideoUpload(vKey, file)
                                              }
                                              onCancelUpload={() =>
                                                cancelVideoUpload(vKey)
                                              }
                                              onChange={(patch) => updateAt(index, patch)}
                                              onLinkChange={(li, patch) =>
                                                updateLink(index, li, patch)
                                              }
                                              onAddLink={() =>
                                                updateAt(index, {
                                                  links: [
                                                    ...(item.links ?? []),
                                                    { title: "", url: "" },
                                                  ],
                                                })
                                              }
                                              onRemoveLink={(li) =>
                                                updateAt(index, {
                                                  links: (item.links ?? []).filter(
                                                    (_: any, i: number) => i !== li
                                                  ),
                                                })
                                              }
                                            />
                                          )}
                                        </div>
                                      );
                                    })}
                                    <p
                                      className={addBtn}
                                      onClick={() => addVideo(subject, unit, chapter)}
                                    >
                                      <AiOutlinePlusCircle className="mr-2" /> Add Video
                                    </p>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                          <p
                            className={addBtn}
                            onClick={() => addChapter(subject, unit)}
                          >
                            <AiOutlinePlusCircle className="mr-2" /> Add Chapter
                          </p>
                        </div>
                      )}
                    </div>
                  );
                })}
                <p className={addBtn} onClick={() => addUnit(subject)}>
                  <AiOutlinePlusCircle className="mr-2" /> Add Unit
                </p>
              </div>
            )}
          </div>
        );
      })}

      <div
        className="flex items-center text-[20px] dark:text-white text-black cursor-pointer"
        onClick={addSubject}
      >
        <AiOutlinePlusCircle className="mr-2" /> Add Subject
      </div>

      {/* subject-wise pricing summary — the course price is the total */}
      <div className="w-full mt-8 rounded-xl border border-brand-600/40 p-4">
        <h2 className="text-[18px] font-Poppins font-semibold dark:text-white text-black mb-3">
          Pricing
        </h2>
        <p className="text-[13px] font-Poppins dark:text-white/60 text-black/60 mb-3">
          Students can buy each subject on its own, or the whole course at
          the total price. A price of 0 makes a subject free.
        </p>
        {tree.map((s, i) => (
          <div
            key={`price-${i}`}
            className="flex justify-between text-[14px] font-Poppins dark:text-white text-black py-1"
          >
            <span>{s.name || "Untitled subject"}</span>
            <span>
              {subjectPrices[s.name]?.price === undefined ||
              subjectPrices[s.name]?.price === ""
                ? "— not set —"
                : `Rs. ${Number(subjectPrices[s.name]?.price) || 0}`}
            </span>
          </div>
        ))}
        <div className="flex justify-between text-[16px] font-Poppins font-semibold dark:text-white text-black pt-2 mt-2 border-t border-brand-600/30">
          <span>Total course price</span>
          <span>
            {totalPrice === 0 ? "Free" : `Rs. ${totalPrice}`}
            {totalOriginal > totalPrice ? (
              <span className="ml-2 line-through opacity-60 font-normal">
                Rs. {totalOriginal}
              </span>
            ) : null}
          </span>
        </div>
      </div>

      <CourseMaterialList
        label="Slides"
        items={slides}
        setItems={setSlides}
        accept="image/*,application/pdf"
      />
      <CourseMaterialList
        label="Notes"
        items={notes}
        setItems={setNotes}
        accept="application/pdf,image/*,text/plain"
      />

      <br />
      <div className="w-full flex items-center justify-between">
        <div
          className="w-full md:w-[180px] flex items-center justify-center h-[40px] bg-brand-600 text-center text-[#fff] rounded mt-8 cursor-pointer"
          onClick={() => setActive(active - 1)}
        >
          Previous
        </div>
        <div
          className="w-full md:w-[180px] flex items-center justify-center h-[40px] bg-brand-600 text-center text-[#fff] rounded mt-8 cursor-pointer"
          onClick={() => handleOptions()}
        >
          Next
        </div>
      </div>
      <br />
      <br />
      <br />
    </div>
  );
};

const VideoFields = ({
  item,
  upload,
  onUploadFile,
  onCancelUpload,
  onChange,
  onLinkChange,
  onAddLink,
  onRemoveLink,
}: {
  item: any;
  upload?: VideoUpload;
  onUploadFile: (file: File) => void;
  onCancelUpload: () => void;
  onChange: (patch: any) => void;
  onLinkChange: (linkIndex: number, patch: any) => void;
  onAddLink: () => void;
  onRemoveLink: (linkIndex: number) => void;
}) => (
  <div className="mt-3">
    <div className="mb-3">
      <label className={styles.label}>Video title</label>
      <input
        type="text"
        placeholder="e.g. Structure of the cell membrane"
        className={styles.input}
        value={item.title ?? ""}
        onChange={(e) => onChange({ title: e.target.value })}
      />
    </div>
    <VideoUploadField
      videoUrl={item.videoUrl ?? ""}
      upload={upload}
      onUploadFile={onUploadFile}
      onCancelUpload={onCancelUpload}
      onLinkChange={(url) => onChange({ videoUrl: url })}
      onDurationDetected={(minutes) =>
        !item.videoLength && onChange({ videoLength: String(minutes) })
      }
    />
    <div className="mb-3">
      <label className={styles.label}>Video length (minutes)</label>
      <input
        type="number"
        placeholder="20"
        className={styles.input}
        value={item.videoLength ?? ""}
        onChange={(e) => onChange({ videoLength: e.target.value })}
      />
    </div>
    <div className="mb-3">
      <label className={styles.label}>Video description</label>
      <textarea
        rows={4}
        placeholder="Optional description"
        className={`${styles.input} !h-min py-2`}
        value={item.description ?? ""}
        onChange={(e) => onChange({ description: e.target.value })}
      />
    </div>
    {(item.links ?? []).map((link: any, linkIndex: number) => (
      <div className="mb-3 block" key={linkIndex}>
        <div className="w-full flex items-center justify-between">
          <label className={styles.label}>Link {linkIndex + 1} (optional)</label>
          <AiOutlineDelete
            className="cursor-pointer text-black dark:text-white text-[18px]"
            onClick={() => onRemoveLink(linkIndex)}
          />
        </div>
        <input
          type="text"
          placeholder="Link title"
          className={styles.input}
          value={link.title ?? ""}
          onChange={(e) => onLinkChange(linkIndex, { title: e.target.value })}
        />
        <input
          type="url"
          placeholder="Link URL"
          className={`${styles.input} mt-2`}
          value={link.url ?? ""}
          onChange={(e) => onLinkChange(linkIndex, { url: e.target.value })}
        />
      </div>
    ))}
    <p
      className="flex items-center text-[15px] dark:text-white text-black cursor-pointer"
      onClick={onAddLink}
    >
      <BsLink45Deg className="mr-2" /> Add Link
    </p>
  </div>
);

type MaterialUpload = {
  fileName: string;
  progress: number;
  xhr: UploadTask;
};

const materialKey = (item: any, index: number) =>
  String(item?._key || item?._id || item?.public_id || item?.url || `material-${index}`);

// Course slides and notes upload directly to R2 in bounded multipart chunks.
const CourseMaterialList = ({
  label,
  items,
  setItems,
  accept,
}: {
  label: string;
  items: any[];
  setItems: React.Dispatch<React.SetStateAction<any[]>>;
  accept: string;
}) => {
  const [uploads, setUploads] = useState<Record<string, MaterialUpload>>({});
  const uploadsRef = useRef(uploads);
  uploadsRef.current = uploads;
  useEffect(
    () => () => Object.values(uploadsRef.current).forEach((upload) => upload.xhr.abort()),
    []
  );

  const addItem = () =>
    setItems((current) => [...current, { _key: newKey(), title: "", url: "" }]);

  const removeItem = (index: number) => {
    const key = materialKey(items[index], index);
    uploadsRef.current[key]?.xhr.abort();
    setItems((current) => current.filter((_, i) => i !== index));
    setUploads((current) => {
      const { [key]: _removed, ...rest } = current;
      return rest;
    });
  };

  const updateItem = (index: number, patch: any) => {
    const key = materialKey(items[index], index);
    setItems((current) =>
      current.map((item, currentIndex) =>
        materialKey(item, currentIndex) === key ? { ...item, ...patch } : item
      )
    );
  };

  const handleFile = async (index: number, file?: File) => {
    if (!file) return;
    const kind = label.toLowerCase() === "slides" ? "slide" : "note";
    const allowed =
      file.type === "application/pdf" ||
      (kind === "slide" && file.type.startsWith("image/")) ||
      (kind === "note" &&
        (file.type === "text/plain" || file.type.startsWith("image/")));
    if (!allowed) {
      toast.error(
        kind === "slide"
          ? "Choose an image or PDF slide file."
          : "Choose a PDF, text, or image notes file."
      );
      return;
    }

    const key = materialKey(items[index], index);
    setItems((current) =>
      current.map((item, currentIndex) =>
        currentIndex === index ? { ...item, _key: key } : item
      )
    );
    uploadsRef.current[key]?.xhr.abort();
    let task: ReturnType<typeof uploadViaR2Multipart>;
    task = uploadViaR2Multipart(
      file,
      "upload-course-material",
      (progress) =>
        setUploads((current) =>
          current[key]?.xhr === task.xhr
            ? { ...current, [key]: { ...current[key], progress } }
            : current
        ),
      { materialKind: kind }
    );
    setUploads((current) => ({
      ...current,
      [key]: { fileName: file.name, progress: 0, xhr: task.xhr },
    }));
    try {
      const media = await task.done;
      setItems((current) =>
        current.map((item, currentIndex) =>
          materialKey(item, currentIndex) === key
            ? {
                ...item,
                _key: key,
                public_id: media.public_id,
                url: media.url,
                fileName: file.name,
              }
            : item
        )
      );
      toast.success(`${file.name} uploaded`);
    } catch (error) {
      const message = error instanceof Error ? error.message : `${label} upload failed`;
      if (message !== "Upload cancelled") toast.error(message);
    } finally {
      setUploads((current) => {
        if (current[key]?.xhr !== task.xhr) return current;
        const { [key]: _finished, ...rest } = current;
        return rest;
      });
    }
  };

  return (
    <div className="w-full mt-10">
      <div className="w-full flex items-center justify-between mb-3">
        <h1 className="text-[20px] font-Poppins dark:text-white text-black">
          {label}
        </h1>
        <p
          className="flex items-center text-[18px] dark:text-white text-black cursor-pointer"
          onClick={() => addItem()}
        >
          <AiOutlinePlusCircle className="mr-2" /> Add {label}
        </p>
      </div>

      {items.length === 0 ? (
        <p className="text-[14px] font-Poppins dark:text-white text-black/60">
          No {label.toLowerCase()} uploaded yet.
        </p>
      ) : (
        items.map((item, index) => (
          <div
            key={materialKey(item, index)}
            className="w-full bg-[#cdc8c817] p-4 rounded-md mb-3"
          >
            <div className="flex w-full items-center justify-between mb-3">
              <label className={styles.label}>
                {label} {index + 1}
              </label>
              <AiOutlineDelete
                className="dark:text-white text-[20px] text-black cursor-pointer"
                onClick={() => removeItem(index)}
              />
            </div>

            <div className="mb-3">
              <label className={styles.label}>Title</label>
              <input
                type="text"
                placeholder={`${label} title`}
                className={`${styles.input}`}
                value={item.title}
                onChange={(e) =>
                  updateItem(index, { title: e.target.value })
                }
              />
            </div>

            {item.fileName ? (
              <>
                <label className={styles.label}>File</label>
                <div className="flex items-center justify-between w-full dark:border-white border-[#00000026] border p-3 mb-3">
                  <span className="text-black dark:text-white">
                    {item.fileName}
                  </span>
                  <span
                  className={`text-brand-600 cursor-pointer ${uploads[materialKey(item, index)] ? "pointer-events-none opacity-50" : ""}`}
                    onClick={() =>
                    !uploads[materialKey(item, index)] &&
                    updateItem(index, { url: "", public_id: undefined, fileName: undefined })
                    }
                  >
                    Replace
                  </span>
                </div>
              </>
            ) : item.url?.startsWith("https") ? (
              <>
                <label className={styles.label}>Existing file</label>
                <div className="flex items-center justify-between gap-3 w-full dark:border-white border-[#00000026] border p-3 mb-3">
                  <span className="text-black dark:text-white truncate">
                    {item.url}
                  </span>
                  <label className="text-brand-600 cursor-pointer shrink-0">
                    Replace
                    <input
                      type="file"
                      accept={accept}
                      className="hidden"
                      disabled={Boolean(uploads[materialKey(item, index)])}
                      onChange={(e) =>
                        void handleFile(index, e.target.files?.[0])
                      }
                      onClick={(e) => {
                        e.currentTarget.value = "";
                      }}
                    />
                  </label>
                </div>
              </>
            ) : (
              <div className="mb-3">
                <label className={styles.label}>File</label>
                <input
                  type="file"
                  accept={accept}
                  className={`${styles.input}`}
                  disabled={Boolean(uploads[materialKey(item, index)])}
                  onChange={(e) =>
                    void handleFile(index, e.target.files?.[0])
                  }
                  onClick={(e) => {
                    e.currentTarget.value = "";
                  }}
                />
              </div>
            )}

            {uploads[materialKey(item, index)] ? (
            <div className="mb-3">
              <div className="flex items-center justify-between text-xs dark:text-white text-black">
                <span>{uploads[materialKey(item, index)].fileName}</span>
                <span>{uploads[materialKey(item, index)].progress}%</span>
              </div>
              <div className="w-full h-1.5 rounded bg-black/10 dark:bg-white/10 mt-2 overflow-hidden">
                <div
                  className="h-full bg-brand-600 transition-all"
                  style={{ width: `${uploads[materialKey(item, index)].progress}%` }}
                />
              </div>
              <button
                type="button"
                className="text-xs text-accent-600 mt-2"
                onClick={() => uploads[materialKey(item, index)].xhr.abort()}
              >
                Cancel upload
              </button>
            </div>
            ) : null}

            {item.url ? (
              <div className="mb-3 block">
                <label className={styles.label}>Preview</label>
                {item.url.startsWith("data:image") ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={item.url}
                    alt={item.title || `${label} preview`}
                    className="max-h-[160px] object-contain border dark:border-white border-[#00000026] p-2 rounded-md w-full"
                  />
                ) : (
                  <span className="text-[12.5px] font-Poppins text-black/60 dark:text-white/60 break-all">
                    {item.fileName ?? item.url}
                  </span>
                )}
              </div>
            ) : null}
          </div>
        ))
      )}
    </div>
  );
};

export default CourseContent;
