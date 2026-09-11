import { useGetUsersAllCoursesQuery } from "@/redux/features/courses/coursesApi";
import React from "react";
import CourseCard from "../Course/CourseCard";
import { CourseCardSkeleton } from "../ui/Skeleton";
import { FiBookOpen, FiArrowRight } from "react-icons/fi";
import Link from "next/link";

const Courses = () => {
  const { data, isLoading } = useGetUsersAllCoursesQuery({});
  const courses = data?.courses || [];

  return (
    <section className="py-16 lg:py-24 bg-surface-50/50 dark:bg-surface-900/50">
      <div className="container-main">
        <div className="text-center mb-12">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400 text-xs font-semibold font-Poppins mb-4">
            <FiBookOpen size={14} />
            Featured Courses
          </div>
          <h2 className="text-3xl sm:text-4xl font-bold font-Josefin text-surface-900 dark:text-white">
            Expand Your Career{" "}
            <span className="text-gradient">Opportunity</span>{" "}
            With Our Courses
          </h2>
          <p className="mt-4 text-surface-500 dark:text-surface-400 font-Poppins max-w-2xl mx-auto">
            Expert-crafted courses designed to help you ace your medical entrance exams
          </p>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 3 }).map((_, i) => (
              <CourseCardSkeleton key={i} />
            ))}
          </div>
        ) : courses.length === 0 ? (
          <div className="text-center py-12">
            <p className="text-surface-500 dark:text-surface-400 font-Poppins">
              No courses available yet. Check back soon!
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {courses.slice(0, 6).map((item: any, index: number) => (
                <CourseCard item={item} key={index} />
              ))}
            </div>
            {courses.length > 6 && (
              <div className="text-center mt-10">
                <Link
                  href="/courses"
                  className="inline-flex items-center gap-2 h-11 px-6 border border-brand-600 text-brand-600 dark:text-brand-400 text-sm font-semibold font-Poppins rounded-xl hover:bg-brand-50 dark:hover:bg-brand-950/30 transition-all"
                >
                  View All Courses
                  <FiArrowRight size={16} />
                </Link>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
};

export default Courses;
