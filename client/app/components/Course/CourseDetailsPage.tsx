"use client";
import { useGetCourseDetailsQuery } from "@/redux/features/courses/coursesApi";
import React, { useState } from "react";
import Loader from "../Loader/Loader";
import Heading from "@/app/utils/Heading";
import Header from "../Header";
import Footer from "../Footer";
import CourseDetails from "./CourseDetails";
import { Skeleton } from "../ui/Skeleton";

type Props = {
  id: string;
};

const CourseDetailsPage = ({ id }: Props) => {
  const [route, setRoute] = useState("Login");
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useGetCourseDetailsQuery(id);

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      {isLoading ? (
        <div>
          <Header route={route} setRoute={setRoute} open={open} setOpen={setOpen} activeItem={1} />
          <main className="container-main py-8">
            <Skeleton className="h-10 w-96 mb-6" />
            <div className="flex flex-col lg:flex-row gap-8">
              <div className="flex-1 space-y-4">
                <Skeleton className="h-24 w-full rounded-2xl" />
                <Skeleton className="h-40 w-full rounded-2xl" />
                <Skeleton className="h-40 w-full rounded-2xl" />
              </div>
              <Skeleton className="h-96 lg:w-[380px] rounded-3xl" />
            </div>
          </main>
          <Footer />
        </div>
      ) : (
        <>
          <Heading
            title={`${data?.course?.name ?? "Course"} - Super100`}
            description="Premium medical entrance preparation courses"
            keywords={data?.course?.tags}
          />
          <Header route={route} setRoute={setRoute} open={open} setOpen={setOpen} activeItem={1} />
          <CourseDetails
            data={data.course}
            setRoute={setRoute}
            setOpen={setOpen}
          />
          <Footer />
        </>
      )}
    </div>
  );
};

export default CourseDetailsPage;