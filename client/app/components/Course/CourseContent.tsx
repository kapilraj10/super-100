import { useGetCourseContentQuery } from "@/redux/features/courses/coursesApi";
import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { FiBookOpen, FiChevronLeft, FiChevronRight, FiLock } from "react-icons/fi";
import Link from "next/link";
import Loader from "../Loader/Loader";
import Heading from "@/app/utils/Heading";
import CourseContentMedia from "./CourseContentMedia";
import Header from "../Header";
import CourseContentList from "./CourseContentList";

type Props = {
  id: string;
  user: any;
};

type SubjectSummary = {
  name: string;
  chapters: number;
  indexes: number[]; // flat indexes into the course content
};

const CourseContent = ({ id, user }: Props) => {
  const { data: contentData, isLoading, isError, refetch } = useGetCourseContentQuery(
    id,
    { refetchOnMountOrArgChange: true },
  );
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const data = contentData?.content;
  const slides = contentData?.slides ?? [];
  const notes = contentData?.notes ?? [];
  // subjects of this course the user hasn't bought (subject-wise purchase)
  const lockedSubjects: string[] = contentData?.access?.lockedSubjects ?? [];

  const [activeVideo, setActiveVideo] = useState(0);
  // courses with several subjects open on a subject picker; picking one
  // shows only that subject's chapters and videos
  const [selectedSubject, setSelectedSubject] = useState<string | null>(null);

  const subjects = useMemo(() => {
    const result: SubjectSummary[] = [];
    const chapterKeys = new Map<string, Set<string>>();
    (data ?? []).forEach((item: any, index: number) => {
      const name = item.subject || "";
      let subject = result.find((x) => x.name === name);
      if (!subject) {
        result.push((subject = { name, chapters: 0, indexes: [] }));
        chapterKeys.set(name, new Set());
      }
      subject.indexes.push(index);
      const chapters = chapterKeys.get(name)!;
      chapters.add(item.chapter ? `${item.unit ?? ""}\u0000${item.chapter}` : `\u0001${item.videoSection ?? ""}`);
      subject.chapters = chapters.size;
    });
    return result;
  }, [data]);

  // ?lesson=<id> (from the subject page) opens that lesson directly, once
  const searchParams = useSearchParams();
  const lessonParam = searchParams?.get("lesson");
  const lessonApplied = useRef(false);
  useEffect(() => {
    if (lessonApplied.current || !lessonParam || !data?.length) return;
    const index = data.findIndex((item: any) => String(item._id) === lessonParam);
    lessonApplied.current = true;
    if (index < 0) return;
    setSelectedSubject(data[index].subject || "");
    setActiveVideo(index);
  }, [lessonParam, data]);

  const hasSubjectPicker =
    (subjects.length >= 2 || lockedSubjects.length > 0) &&
    subjects.some((x) => x.name);
  const current = hasSubjectPicker
    ? subjects.find((x) => x.name === selectedSubject)
    : undefined;

  const openSubject = (subject: SubjectSummary) => {
    setSelectedSubject(subject.name);
    setActiveVideo(subject.indexes[0] ?? 0);
    window.scrollTo({ top: 0 });
  };

  if (isLoading) return <Loader />;

  // failed to load, or a course with no lessons yet — the player below
  // indexes into `data`, so it must never render without lessons
  if (isError || !data?.length) {
    return (
      <>
        <Header activeItem={1} open={open} setOpen={setOpen} route={route} setRoute={setRoute} />
        <div className="bg-white dark:bg-surface-900 min-h-[70vh] flex flex-col items-center justify-center gap-4 px-6 text-center">
          <Heading title="Course content" description="Course lessons" keywords="course" />
          <h1 className="text-xl font-bold font-Josefin text-navy dark:text-white">
            {isError ? "Couldn't load this course" : "No lessons yet"}
          </h1>
          <p className="max-w-md text-sm font-Poppins text-surface-500 dark:text-surface-400">
            {isError
              ? "Please check your connection and try again."
              : "Lessons for this course will appear here once they are added."}
          </p>
          <div className="flex gap-3">
            {isError && (
              <button
                onClick={() => refetch()}
                className="bg-brand-600 hover:bg-brand-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold font-Poppins"
              >
                Try again
              </button>
            )}
            <Link
              href={`/course/${id}`}
              className="bg-surface-100 hover:bg-surface-200 dark:bg-surface-800 text-navy dark:text-white px-5 py-2.5 rounded-xl text-sm font-semibold font-Poppins"
            >
              Back to course
            </Link>
          </div>
        </div>
      </>
    );
  }

  return (
    <>
      <Header
        activeItem={1}
        open={open}
        setOpen={setOpen}
        route={route}
        setRoute={setRoute}
      />
      <div className="bg-white dark:bg-surface-900 min-h-screen">
        {hasSubjectPicker && !current ? (
          <div className="container-main py-8">
            <Heading
              title="Subjects"
              description="Choose a subject"
              keywords="course,subjects"
            />
            <h1 className="text-2xl sm:text-3xl font-bold font-Josefin text-navy dark:text-white">
              Choose a subject
            </h1>
            <p className="mt-1 mb-6 text-surface-500 dark:text-surface-400 font-Poppins text-sm">
              Pick a subject to see its chapters and videos.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {subjects.map((subject) => (
                <button
                  key={subject.name || "_"}
                  onClick={() => openSubject(subject)}
                  className="flex items-center gap-4 text-left rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-5 shadow-soft-sm dark:shadow-none hover:border-brand-400/60 transition-colors"
                >
                  <span className="shrink-0 w-12 h-12 rounded-xl bg-brand-50 dark:bg-brand-950/50 text-brand-600 dark:text-brand-400 flex items-center justify-center">
                    <FiBookOpen size={22} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-Poppins font-semibold text-navy dark:text-white truncate">
                      {subject.name || "General"}
                    </span>
                    <span className="block text-[13px] font-Poppins text-surface-400">
                      {subject.chapters} {subject.chapters === 1 ? "chapter" : "chapters"} ·{" "}
                      {subject.indexes.length} {subject.indexes.length === 1 ? "video" : "videos"}
                    </span>
                  </span>
                  <FiChevronRight className="shrink-0 text-surface-400" size={18} />
                </button>
              ))}
              {lockedSubjects.map((name) => (
                <Link
                  key={`locked-${name}`}
                  href={`/course/${id}?subject=${encodeURIComponent(name)}`}
                  className="flex items-center gap-4 text-left rounded-2xl border border-dashed border-surface-200 dark:border-surface-700 bg-surface-50 dark:bg-surface-800/40 p-5 opacity-80 hover:opacity-100 transition-opacity"
                >
                  <span className="shrink-0 w-12 h-12 rounded-xl bg-surface-100 dark:bg-surface-800 text-surface-400 flex items-center justify-center">
                    <FiLock size={20} />
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-Poppins font-semibold text-navy dark:text-white truncate">
                      {name}
                    </span>
                    <span className="block text-[13px] font-Poppins text-brand-600 dark:text-brand-400">
                      Locked · Buy this subject
                    </span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <>
            <Heading
              title={data[activeVideo]?.title}
              description="Course lesson"
              keywords={data[activeVideo]?.tags}
            />
            <div className="container-main py-6">
              {current && (
                <div className="flex items-center gap-3 mb-4">
                  <button
                    onClick={() => setSelectedSubject(null)}
                    className="inline-flex items-center gap-1 font-Poppins text-sm text-brand-600 dark:text-brand-400"
                  >
                    <FiChevronLeft size={16} />
                    All subjects
                  </button>
                  <span className="text-surface-300">/</span>
                  <span className="font-Poppins font-semibold text-navy dark:text-white">
                    {current.name || "General"}
                  </span>
                </div>
              )}
              <div className="grid grid-cols-1 lg:grid-cols-10 gap-6 items-start">
                <div className="lg:col-span-7 min-w-0">
                  <CourseContentMedia
                    data={data}
                    id={id}
                    activeVideo={activeVideo}
                    setActiveVideo={setActiveVideo}
                    user={user}
                    refetch={refetch}
                    slides={slides}
                    notes={notes}
                    lessonIndexes={current?.indexes}
                    subjectFilter={current?.name}
                  />
                </div>
                {/* chapter list: beside the player on desktop, below it on mobile */}
                <div className={`${current ? "" : "hidden lg:block"} lg:col-span-3`}>
                  <CourseContentList
                    setActiveVideo={setActiveVideo}
                    data={data}
                    activeVideo={activeVideo}
                    subject={current?.name}
                  />
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </>
  );
};

export default CourseContent;
