"use client";
import { useGetUsersAllCoursesQuery } from "@/redux/features/courses/coursesApi";
import React from "react";
import Link from "next/link";
import { FiArrowRight, FiBookOpen } from "react-icons/fi";
import CourseCard from "../Course/CourseCard";
import { CourseCardSkeleton } from "../ui/Skeleton";
import ErrorState from "../ui/ErrorState";
import Reveal from "../ui/Reveal";
import SectionHeading from "./SectionHeading";

const Courses = () => {
  const { data, isLoading, isError, refetch } = useGetUsersAllCoursesQuery({});
  const courses: any[] = data?.courses || [];

  return (
    <section
      id="courses"
      aria-labelledby="courses-title"
      className="scroll-mt-20 py-20 lg:py-28 bg-[color:var(--brand-bg)] dark:bg-surface-900/60"
    >
      <div className="container-main">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
          <SectionHeading
            id="courses-title"
            align="left"
            eyebrow="Courses"
            title="Start with a course"
            description="Browse the courses currently available on Super 100 and preview what's inside before you enrol."
          />
          {courses.length > 0 && (
            <Reveal className="shrink-0">
              <Link
                href="/courses"
                className="group inline-flex items-center gap-2 h-11 px-5 rounded-xl border border-brand-200 dark:border-brand-800 text-brand-700 dark:text-brand-300 text-sm font-semibold font-Poppins hover:bg-white dark:hover:bg-brand-950/40 transition-colors focus-ring"
              >
                View all courses
                <FiArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
              </Link>
            </Reveal>
          )}
        </div>

        <div className="mt-12">
          {isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6" aria-busy="true" aria-label="Loading courses">
              {Array.from({ length: 3 }).map((_, i) => (
                <CourseCardSkeleton key={i} />
              ))}
            </div>
          ) : isError ? (
            <ErrorState
              title="Couldn't load courses"
              description="Please check your connection and try again."
              onRetry={refetch}
            />
          ) : courses.length === 0 ? (
            <div className="flex flex-col items-center text-center py-14 rounded-3xl border border-dashed border-surface-300 dark:border-surface-700">
              <span className="w-12 h-12 rounded-xl bg-brand-50 dark:bg-brand-900/40 text-brand-600 flex items-center justify-center">
                <FiBookOpen size={22} aria-hidden />
              </span>
              <p className="mt-4 text-surface-600 dark:text-surface-400 font-Poppins">
                New courses are on the way — check back soon.
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {courses.slice(0, 6).map((item, index) => (
                <Reveal as="li" key={item._id ?? index} delay={(index % 3) * 90}>
                  <CourseCard item={item} />
                </Reveal>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
};

export default Courses;
