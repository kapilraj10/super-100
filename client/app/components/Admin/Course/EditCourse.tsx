"use client";
import React, { FC, useEffect, useState } from "react";
import CourseInformation from "./CourseInformation";
import CourseOptions from "./CourseOptions";
import CourseData from "./CourseData";
import CourseLinks from "./CourseLinks";
import CourseContent, {
  emptyVideo,
  subjectPricesPayload,
  type SubjectPriceMap,
} from "./CourseContent";
import CoursePreview from "./CoursePreview";
import BatchSubjects, {
} from "./BatchSubjects";
import { useEditCourseMutation, useGetAllCoursesQuery } from "../../../../redux/features/courses/coursesApi";
import { toast } from "react-hot-toast";
import { useRouter } from "next/navigation";

type Props = {
    id: string;
};

const EditCourse:FC<Props> = ({id}) => {
  const router = useRouter();
    const [editCourse,{isSuccess,error}] = useEditCourseMutation();
    const { data, refetch } = useGetAllCoursesQuery(
        {},
        { refetchOnMountOrArgChange: true }
      );
    
      const editCourseData = data && data.courses.find((i:any) => i._id === id);
      // migrated / new batches keep their content in Subjects. An older course
      // with no lessons opens in subject mode too; one that still has old
      // lessons can be switched explicitly (its lessons are then replaced).
      const legacyLessons: number = editCourseData && !editCourseData.usesSubjects
        ? (editCourseData.courseData ?? []).length
        : 0;
      const [switchToSubjects, setSwitchToSubjects] = useState(false);
      const subjectMode = Boolean(
        editCourseData && (editCourseData.usesSubjects || legacyLessons === 0 || switchToSubjects)
      );
      const [subjectIds, setSubjectIds] = useState<string[]>([]);
      
  useEffect(() => {
    if (isSuccess) {
      toast.success("Course updated.");
      router.replace("/admin/courses");
    }
    if (error) {
      if ("data" in error) {
        const errorMessage = error as any;
        toast.error(errorMessage.data.message);
      }
    }
  }, [isSuccess, error]);


  const [active, setActive] = useState(0);


  useEffect(() => {
    if (editCourseData) {
      setCourseInfo({
        name: editCourseData.name,
        description: editCourseData.description,
        price: editCourseData.price,
        estimatedPrice: editCourseData?.estimatedPrice,
        tags: editCourseData.tags,
        level: editCourseData.level,
        categories:editCourseData.categories,
        demoUrl: editCourseData.demoUrl,
        thumbnail: editCourseData?.thumbnail?.url,
        validityDays: editCourseData?.validityDays ? String(editCourseData.validityDays) : "",
      })
      setSubjectIds((editCourseData.subjects ?? []).map((x: any) => String(x?._id ?? x)));
      setBenefits(editCourseData.benefits);
      setPrerequisites(editCourseData.prerequisites);
      // older courses only have flat sections — slot them under a default
      // subject/unit so the Subject → Unit → Chapter editor can show them
      setCourseContentData(
        (editCourseData.courseData ?? []).map((item: any) => ({
          ...item,
          subject: item.subject || "General",
          unit: item.unit || "Unit 1",
          chapter: item.chapter || item.videoSection || "Chapter 1",
          links: item.links?.length ? item.links : [{ title: "", url: "" }],
        }))
      );
      const prevLive =
        editCourseData.liveClasses?.map((x: any) => String(x._id ?? x)) ?? [];
      const prevQuizzes =
        editCourseData.quizzes?.map((x: any) => String(x._id ?? x)) ?? [];
      setLinkedLiveClasses(prevLive);
      setLinkedQuizzes(prevQuizzes);
      // prefill subject prices; an older single-subject course inherits
      // its course price so re-saving keeps the same price
      const prices: SubjectPriceMap = {};
      (editCourseData.subjectPrices ?? []).forEach((p: any) => {
        prices[p.subject] = {
          price: String(p.price ?? ""),
          estimatedPrice: p.estimatedPrice ? String(p.estimatedPrice) : "",
        };
      });
      if (!editCourseData.subjectPrices?.length) {
        const names = Array.from(
          new Set(
            (editCourseData.courseData ?? []).map(
              (item: any) => item.subject || "General"
            )
          )
        ) as string[];
        if (names.length === 1) {
          prices[names[0]] = {
            price: String(editCourseData.price ?? ""),
            estimatedPrice: editCourseData.estimatedPrice
              ? String(editCourseData.estimatedPrice)
              : "",
          };
        }
      }
      setSubjectPrices(prices);
      setSlides(editCourseData.slides ?? []);
      setNotes(editCourseData.notes ?? []);
    }
  }, [editCourseData]);


  const [courseInfo, setCourseInfo] = useState({
    name: "",
    description:  "",
    price:  "",
    estimatedPrice:  "",
    tags: "",
    level:  "",
    categories:"",
    demoUrl:  "",
    thumbnail:  "",
    validityDays: "",
  });
  const [benefits, setBenefits] = useState([{ title: "" }]);
  const [prerequisites, setPrerequisites] = useState([{ title: "" }]);
  const [courseContentData, setCourseContentData] = useState<any[]>([
    emptyVideo("Subject 1", "Unit 1", "Chapter 1"),
  ]);

  const [courseData, setCourseData] = useState({});
  const [linkedLiveClasses, setLinkedLiveClasses] = useState<string[]>([]);
  const [linkedQuizzes, setLinkedQuizzes] = useState<string[]>([]);
  const [slides, setSlides] = useState<any[]>([]);
  const [notes, setNotes] = useState<any[]>([]);
  const [subjectPrices, setSubjectPrices] = useState<SubjectPriceMap>({});


  const handleSubmit = async () => {
    // Format benefits array
    const formattedBenefits = benefits.map((benefit) => ({
      title: benefit.title,
    }));
    // Format prerequisites array
    const formattedPrerequisites = prerequisites.map((prerequisite) => ({
      title: prerequisite.title,
    }));

    // Format course content array
    const formattedCourseContentData = courseContentData.map(
      (courseContent: any) => ({
        // keep the lecture id so student progress / Q&A survive edits
        ...(courseContent._id ? { _id: courseContent._id } : {}),
        ...(courseContent.questions ? { questions: courseContent.questions } : {}),
        videoUrl: String(courseContent.videoUrl ?? "").trim(),
        title: courseContent.title,
        description: courseContent.description,
        videoLength: courseContent.videoLength,
        subject: courseContent.subject,
        unit: courseContent.unit,
        chapter: courseContent.chapter,
        videoSection: courseContent.chapter || courseContent.videoSection,
        links: (courseContent.links ?? [])
          .filter((link: any) => link.title || link.url)
          .map((link: any) => ({
            title: link.title,
            url: link.url,
          })),
        suggestion: courseContent.suggestion,
      })
    );

    if (subjectMode) {
      setCourseData({
        name: courseInfo.name,
        description: courseInfo.description,
        categories: courseInfo.categories,
        price: Number(courseInfo.price) || 0,
        // "" clears the discount
        estimatedPrice: courseInfo.estimatedPrice ?? "",
        validityDays: courseInfo.validityDays === "" ? 0 : Number(courseInfo.validityDays),
        tags: courseInfo.tags,
        thumbnail: courseInfo.thumbnail,
        level: courseInfo.level,
        demoUrl: courseInfo.demoUrl,
        benefits: formattedBenefits,
        prerequisites: formattedPrerequisites,
        subjects: subjectIds,
        liveClasses: linkedLiveClasses,
        quizzes: linkedQuizzes,
      });
      return;
    }

    //   prepare our data object
    const data = {
      name: courseInfo.name,
      description: courseInfo.description,
      categories: courseInfo.categories,
      // course price = total of the subject prices (also enforced by the API)
      price: subjectPricesPayload(courseContentData, subjectPrices).reduce(
        (sum, p) => sum + p.price,
        0
      ),
      subjectPrices: subjectPricesPayload(courseContentData, subjectPrices),
      estimatedPrice: courseInfo.estimatedPrice,
      tags: courseInfo.tags,
      thumbnail: courseInfo.thumbnail,
      level: courseInfo.level,
      demoUrl: courseInfo.demoUrl,
      totalVideos: courseContentData.length,
      benefits: formattedBenefits,
      prerequisites: formattedPrerequisites,
      courseData: formattedCourseContentData,
      liveClasses: linkedLiveClasses,
      quizzes: linkedQuizzes,
      slides,
      notes,
    };

    setCourseData(data);
  };


  const handleCourseCreate = async (e: any) => {
    const data = courseData;
    await editCourse({id:editCourseData?._id,data});
  };

  return (
    <div className="w-full flex min-h-screen">
      <div className="w-[80%]">
        {active === 0 && (
          <CourseInformation
            courseInfo={courseInfo}
            setCourseInfo={setCourseInfo}
            active={active}
            setActive={setActive}
            subjectMode={subjectMode}
          />
        )}

        {active === 1 && (
          <CourseData
            benefits={benefits}
            setBenefits={setBenefits}
            prerequisites={prerequisites}
            setPrerequisites={setPrerequisites}
            active={active}
            setActive={setActive}
          />
        )}

        {active === 2 && (
          <CourseLinks
            linkedLiveClasses={linkedLiveClasses}
            setLinkedLiveClasses={setLinkedLiveClasses}
            linkedQuizzes={linkedQuizzes}
            setLinkedQuizzes={setLinkedQuizzes}
            active={active}
            setActive={setActive}
          />
        )}

        {active === 3 && subjectMode && (
          <BatchSubjects
            active={active}
            setActive={setActive}
            subjectIds={subjectIds}
            setSubjectIds={setSubjectIds}
            handleSubmit={handleSubmit}
          />
        )}

        {active === 3 && !subjectMode && (
          <div className="w-[90%] m-auto mt-24 -mb-16 rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/20 p-4 font-Poppins text-sm text-amber-800 dark:text-amber-300">
            <p>
              This course still uses the old content editor ({legacyLessons} video{legacyLessons === 1 ? "" : "s"}).
              To keep these videos, move them into Subjects with the migration
              (<code>npm run migrate:subjects</code>); the course then opens with the subject tick boxes.
            </p>
            <button
              type="button"
              className="mt-3 underline font-semibold"
              onClick={() => {
                if (
                  window.confirm(
                    `Switch to subject tick boxes now? The ${legacyLessons} old video(s) of this course will be replaced by the videos of the subjects you tick when you save.`
                  )
                ) {
                  setSwitchToSubjects(true);
                }
              }}
            >
              Switch to subject tick boxes anyway
            </button>
          </div>
        )}

        {active === 3 && !subjectMode && (
          <CourseContent
            active={active}
            setActive={setActive}
            courseContentData={courseContentData}
            setCourseContentData={setCourseContentData}
            handleSubmit={handleSubmit}
            slides={slides}
            setSlides={setSlides}
            notes={notes}
            setNotes={setNotes}
            subjectPrices={subjectPrices}
            setSubjectPrices={setSubjectPrices}
          />
        )}

        {active === 4 && (
          <CoursePreview
            active={active}
            setActive={setActive}
            courseData={courseData}
            handleCourseCreate={handleCourseCreate}
            isEdit={true}
          />
        )}
      </div>
      <div className="w-[20%] mt-[100px] h-screen fixed z-[-1] top-18 right-0">
        <CourseOptions active={active} setActive={setActive} subjectMode={subjectMode} />
      </div>
    </div>
  );
};

export default EditCourse;
