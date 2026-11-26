"use client";
import { useGetCourseDetailsQuery } from "@/redux/features/courses/coursesApi";
import React, { useState } from "react";
import Loader from "../Loader/Loader";
import Heading from "@/app/utils/Heading";
import Header from "../Header";
import Footer from "../Footer";
import CourseDetails from "./CourseDetails";
import { Skeleton } from "../ui/Skeleton";
import EmptyState from "../ui/EmptyState";
import Link from "next/link";
import { FiBookOpen } from "react-icons/fi";

type Props = {
  id: string;
};

const CourseDetailsPage = ({ id }: Props) => {
  const [route, setRoute] = useState("Login");
  const [open, setOpen] = useState(false);
  const { data, isLoading } = useGetCourseDetailsQuery(id);
  const course = data?.course;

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
      ) : !course ? (
        <div>
          <Heading title="Course not found" description="This course is not available." keywords="Super 100" />
          <Header route={route} setRoute={setRoute} open={open} setOpen={setOpen} activeItem={1} />
          <main className="container-main py-10 min-h-[60vh]">
            <EmptyState
              icon={<FiBookOpen size={28} />}
              title="Course not found"
              description="This course may have been removed, or the link is incorrect."
              action={
                <Link href="/courses" className="inline-flex px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white text-[14px] font-semibold font-Poppins">
                  Browse courses
                </Link>
              }
            />
          </main>
          <Footer />
        </div>
      ) : (
        <>
          <Heading
            title={data?.course?.name ?? "Course"}
            description="Course overview, curriculum and student reviews."
            keywords={data?.course?.tags}
          />
          <Header route={route} setRoute={setRoute} open={open} setOpen={setOpen} activeItem={1} />
          <CourseDetails
            data={course}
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