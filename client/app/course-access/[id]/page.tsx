'use client'
import CourseContent from "@/app/components/Course/CourseContent";
import Loader from "@/app/components/Loader/Loader";
import { useLoadUserQuery } from "@/redux/features/api/apiSlice";
import { useGetCourseDetailsQuery } from "@/redux/features/courses/coursesApi";
import Link from "next/link";
import { useRouter } from "next/navigation";
import React, { useEffect } from "react";
import { FiBookOpen, FiLock } from "react-icons/fi";
import { hasActiveCourse } from "@/app/utils/access";

type Props = {
  params: any;
};

const Page = ({ params }: Props) => {
  const router = useRouter();
  const id = params.id;
  const { isLoading, error, data } = useLoadUserQuery(undefined, {});
  const { data: courseData } = useGetCourseDetailsQuery(id);

  const accessAllowed =
    data &&
    !error &&
    (data.user.role === "admin" ||
      Number(courseData?.course?.price) === 0 ||
      hasActiveCourse(data.user, id) ||
      // bought one or more subjects of this course
      (data.user.subjects ?? []).some((item: any) => item.courseId === id) ||
      // older courses not yet re-saved may still mark a subject as free
      (courseData?.course?.subjectPrices ?? []).some(
        (p: any) => Number(p.price) === 0
      ));

  useEffect(() => {
    if (error) {
      router.replace("/");
    }
  }, [error]);

  if (isLoading) {
    return <Loader />;
  }

  if (data && !accessAllowed) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-5 px-5">
        <div className="w-16 h-16 rounded-2xl bg-red-50 dark:bg-red-950/40 flex items-center justify-center">
          <FiLock size={26} className="text-red-500" />
        </div>
        <div className="text-center">
          <p className="text-navy dark:text-white text-lg font-Poppins font-semibold">
            You haven&apos;t enrolled in this course yet.
          </p>
          <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins mt-1">
            Enroll to unlock every lesson, note and quiz in this course.
          </p>
        </div>
        <Link
          href={`/course/${id}`}
          className="inline-flex items-center gap-2 bg-brand-600 hover:bg-brand-700 text-white px-7 py-3 rounded-xl font-Poppins font-semibold text-sm transition-all shadow-brand hover:shadow-brand-lg active:scale-[0.98]"
        >
          <FiBookOpen size={16} />
          View Course
        </Link>
      </div>
    );
  }

  if (!data || !accessAllowed) {
    return <Loader />;
  }

  return (
    <div>
      <CourseContent id={id} user={data.user} />
    </div>
  );
};

export default Page;