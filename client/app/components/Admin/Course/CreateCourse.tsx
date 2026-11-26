"use client";
import React, { useEffect, useState } from "react";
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
import { useCreateCourseMutation } from "../../../../redux/features/courses/coursesApi";
import { toast } from "react-hot-toast";
import { useRouter } from "next/navigation";

type Props = {};

const CreateCourse = (props: Props) => {
  const router = useRouter();
  const [createCourse, { isLoading, isSuccess, error }] =
    useCreateCourseMutation();

  useEffect(() => {
    if (isSuccess) {
      toast.success("Course created.");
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
  const [courseInfo, setCourseInfo] = useState({
    name: "",
    description: "",
    price: "",
    estimatedPrice: "",
    tags: "",
    level: "",
    categories:"",
    demoUrl: "",
    thumbnail: "",
    validityDays: "",
  });
  // new batches are always subject-based: content lives in Subjects
  const subjectMode = true;
  const [subjectIds, setSubjectIds] = useState<string[]>([]);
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
    if (!isLoading) {
      await createCourse(data);
    }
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
          />
        )}
      </div>
      <div className="w-[20%] mt-[100px] h-screen fixed z-[-1] top-18 right-0">
        <CourseOptions active={active} setActive={setActive} subjectMode={subjectMode} />
      </div>
    </div>
  );
};

export default CreateCourse;
