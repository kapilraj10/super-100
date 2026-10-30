import React, { FC, useState } from "react";
import { BsChevronDown, BsChevronUp } from "react-icons/bs";
import { FiPlayCircle } from "react-icons/fi";

// "Untitled Section" is the wizard placeholder; never surface it to users.
const isUntitledSection = (v: any): boolean =>
  typeof v === "string"
    ? v === "Untitled Section" || /^Untitled Section( \d+)?$/.test(v.trim())
    : true;

const sectionDisplayName = (section: string, index: number): string =>
  !section || isUntitledSection(section) ? `Section ${index + 1}` : section;

const toMinutes = (v: any): number => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

type Props = {
  data: any;
  activeVideo?: number;
  setActiveVideo?: any;
  isDemo?: boolean;
  // show only this subject's chapters (subject heading hidden)
  subject?: string;
};

const CourseContentList: FC<Props> = (props) => {
  const [visibleSections, setVisibleSections] = useState<Set<string>>(
    new Set<string>(),
  );

  // group by subject, then by unit + chapter. Lessons without a subject
  // (older courses) fall back to their flat videoSection.
  const data: any[] = props.data ?? [];
  const subjects: {
    name: string;
    sections: { key: string; label: string; unit: string; videos: any[] }[];
  }[] = [];
  data.forEach((item: any) => {
    if (props.subject !== undefined && (item.subject || "") !== props.subject)
      return;
    const subjectName = item.subject || "";
    let subject = subjects.find((x) => x.name === subjectName);
    if (!subject)
      subjects.push((subject = { name: subjectName, sections: [] }));
    const key = item.chapter
      ? `${item.unit ?? ""}\u0000${item.chapter}`
      : `\u0001${item.videoSection ?? ""}`;
    let section = subject.sections.find((x) => x.key === key);
    if (!section) {
      subject.sections.push(
        (section = {
          key,
          label: item.chapter || item.videoSection || "",
          unit: item.chapter ? (item.unit ?? "") : "",
          videos: [],
        }),
      );
    }
    section.videos.push(item);
  });

  let sectionCounter = 0;

  const toggleSection = (section: string) => {
    const newVisibleSections = new Set(visibleSections);
    if (newVisibleSections.has(section)) {
      newVisibleSections.delete(section);
    } else {
      newVisibleSections.add(section);
    }
    setVisibleSections(newVisibleSections);
  };

  return (
    <div
      className={`mt-[15px] w-full ${
        !props.isDemo && "lg:min-h-screen lg:sticky lg:top-24 lg:z-30"
      }`}
    >
      {subjects.map((subject) => (
        <div key={subject.name || "_"}>
          {subject.name && props.subject === undefined && (
            <h3 className="text-[13px] font-Poppins font-semibold uppercase tracking-wider text-brand-600 dark:text-brand-400 mt-5 mb-2 px-1">
              {subject.name}
            </h3>
          )}
          {subject.sections.map((sectionData) => {
            const section = `${subject.name}\u0002${sectionData.key}`;
            const sectionIndex = sectionCounter++;
            const isSectionVisible = visibleSections.has(section);

            const sectionVideos: any[] = sectionData.videos;

            const sectionVideoCount: number = sectionVideos.length;
            const sectionVideoLength: number = sectionVideos.reduce(
              (totalLength: number, item: any) =>
                totalLength + toMinutes(item.videoLength),
              0,
            );

            const sectionContentHours: number = sectionVideoLength / 60;
            const hasSectionLength = sectionVideoLength > 0;

            return (
              <div
                className={`rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 overflow-hidden mb-4 ${
                  props.isDemo ? "" : "shadow-soft-sm dark:shadow-none"
                }`}
                key={section}
              >
                <div
                  className="w-full flex justify-between items-center px-4 py-3.5 cursor-pointer hover:bg-surface-50 dark:hover:bg-surface-800/40 transition-colors"
                  onClick={() => toggleSection(section)}
                >
                  <div className="min-w-0">
                    {sectionData.unit && (
                      <p className="text-[11px] font-Poppins text-surface-400 truncate">
                        {sectionData.unit}
                      </p>
                    )}
                    <h2 className="text-[15px] font-Poppins font-semibold text-navy dark:text-white truncate">
                      {sectionDisplayName(sectionData.label, sectionIndex)}
                    </h2>
                    <p className="text-[12px] font-Poppins text-surface-400">
                      {sectionVideoCount}{" "}
                      {sectionVideoCount === 1 ? "Lesson" : "Lessons"}
                      {hasSectionLength && (
                        <>
                          {" "}
                          ·{" "}
                          {sectionVideoLength < 60
                            ? sectionVideoLength
                            : sectionContentHours.toFixed(2)}{" "}
                          {sectionVideoLength >= 60 ? "hrs" : "min"}
                        </>
                      )}
                    </p>
                  </div>
                  <button className="text-surface-400 shrink-0 ml-3">
                    {isSectionVisible ? (
                      <BsChevronUp size={16} />
                    ) : (
                      <BsChevronDown size={16} />
                    )}
                  </button>
                </div>

                {isSectionVisible && (
                  <div className="px-2 pb-2">
                    {sectionVideos.map((item: any, index: number) => {
                      // index into the flat courseData list the player uses
                      const videoIndex: number = data.indexOf(item);
                      const minutes: number = toMinutes(item.videoLength);
                      const contentLength: number = minutes / 60;
                      const isActive = videoIndex === props.activeVideo;
                      return (
                        <div
                          className={`w-full flex flex-col gap-1 px-3 py-2.5 rounded-xl cursor-pointer transition-all mb-1 ${
                            isActive
                              ? "bg-brand-50 dark:bg-brand-950/40 border border-brand-200 dark:border-brand-900"
                              : "hover:bg-surface-50 dark:hover:bg-surface-800/50"
                          }`}
                          key={item._id}
                          onClick={() =>
                            props.isDemo
                              ? null
                              : props?.setActiveVideo(videoIndex)
                          }
                        >
                          <div className="flex items-start gap-2.5">
                            <FiPlayCircle
                              size={18}
                              className={`mt-0.5 shrink-0 ${
                                isActive
                                  ? "text-brand-600 dark:text-brand-400"
                                  : "text-surface-400"
                              }`}
                            />
                            <h1
                              className={`text-[13.5px] font-Poppins break-words ${
                                isActive
                                  ? "text-brand-700 dark:text-brand-400 font-semibold"
                                  : "text-surface-700 dark:text-surface-300"
                              }`}
                            >
                              {item.title}
                            </h1>
                          </div>
                          {props.isDemo && minutes > 0 && (
                            <h5 className="pl-7 text-[12px] font-Poppins text-surface-400">
                              {minutes >= 60
                                ? contentLength.toFixed(2)
                                : minutes}{" "}
                              {minutes >= 60 ? "hrs" : "min"}
                            </h5>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
};

export default CourseContentList;
