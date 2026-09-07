'use client'
import CourseContent from "@/app/components/Course/CourseContent";
import Loader from "@/app/components/Loader/Loader";
import { useLoadUserQuery } from "@/redux/features/api/apiSlice";
import { useGetCourseDetailsQuery } from "@/redux/features/courses/coursesApi";
import Link from "next/link";
import { redirect } from "next/navigation";
import React, { useEffect } from "react";

type Props = {
    params:any;
}

const Page = ({params}: Props) => {
    const id = params.id;
  const { isLoading, error, data } = useLoadUserQuery(undefined, {});
  // course light doc includes `price` so we can tell free courses apart (they
  // are never pushed to user.courses)
  const { data: courseData } = useGetCourseDetailsQuery(id);

  const accessAllowed =
    data &&
    !error &&
    (data.user.role === "admin" ||
      Number(courseData?.course?.price) === 0 ||
      // user.courses entries are stored as { courseId }; older docs may have
      // the object flattened under _id — accept both forms
      data.user.courses.some((item: any) => {
        const refId = item.courseId ?? item._id;
        return refId === id;
      }));

  useEffect(() => {
    if (error) {
      redirect("/");
    }
  }, [error]);

  if (isLoading) {
    return <Loader />;
  }

  if (data && !accessAllowed) {
    return (
      <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 px-5">
        <p className="text-black dark:text-white text-[18px] font-Poppins text-center">
          This course has not been purchased yet.
        </p>
        <Link
          href={`/course/${id}`}
          className="bg-[#2190ff] hover:bg-[#147dd8] text-white px-6 py-2.5 rounded-lg font-semibold"
        >
          Buy this course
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
}

export default Page