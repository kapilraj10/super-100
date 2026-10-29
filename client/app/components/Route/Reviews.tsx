"use client";
import React, { useMemo } from "react";
import { useGetUsersAllCoursesQuery } from "@/redux/features/courses/coursesApi";
import Ratings from "@/app/utils/Ratings";
import Reveal from "../ui/Reveal";
import SectionHeading from "./SectionHeading";

// "Anisha Gurung" -> "Anisha G." — enough to be personal, not identifying
const shortName = (name?: string) => {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "Student";
  return parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
};

/**
 * Genuine course reviews left by enrolled students (from the public course
 * list — no extra request; RTK Query shares the cache with <Courses />).
 * Renders nothing until real reviews exist.
 */
const Reviews = () => {
  const { data } = useGetUsersAllCoursesQuery({});

  const reviews = useMemo(() => {
    const all: any[] = [];
    for (const course of data?.courses ?? []) {
      for (const review of course.reviews ?? []) {
        if (review?.comment?.trim() && Number(review.rating) >= 4) {
          all.push({ ...review, courseName: course.name });
        }
      }
    }
    return all
      .sort(
        (a, b) =>
          new Date(b.createdAt ?? 0).getTime() - new Date(a.createdAt ?? 0).getTime(),
      )
      .slice(0, 3);
  }, [data]);

  if (reviews.length === 0) return null;

  return (
    <section aria-labelledby="reviews-title" className="py-20 lg:py-28">
      <div className="container-main">
        <SectionHeading
          id="reviews-title"
          eyebrow="Student reviews"
          title="What learners say about their courses"
          description="Reviews written by students enrolled in Super 100 courses."
        />
        <ul className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-6">
          {reviews.map((review, index) => (
            <Reveal
              as="li"
              key={review._id ?? index}
              delay={index * 100}
              className="flex flex-col p-7 rounded-2xl bg-white dark:bg-surface-900 border border-surface-200/80 dark:border-surface-800 shadow-card dark:shadow-none"
            >
              <div className="flex items-center gap-1" aria-label={`Rated ${review.rating} out of 5`}>
                <Ratings rating={review.rating} />
              </div>
              <blockquote className="mt-4 flex-1 text-[15px] text-surface-700 dark:text-surface-300 font-Poppins leading-relaxed line-clamp-6">
                &ldquo;{review.comment}&rdquo;
              </blockquote>
              <div className="mt-6 pt-5 border-t border-surface-100 dark:border-surface-800 flex items-center gap-3">
                <span
                  aria-hidden
                  className="w-10 h-10 shrink-0 rounded-full bg-brand-50 dark:bg-brand-900/40 flex items-center justify-center text-sm font-bold text-brand-700 dark:text-brand-300 font-Poppins"
                >
                  {shortName(review.user?.name).charAt(0)}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-navy dark:text-white font-Poppins">
                    {shortName(review.user?.name)}
                  </p>
                  <p className="text-xs text-surface-500 font-Poppins truncate">
                    {review.courseName}
                  </p>
                </div>
              </div>
            </Reveal>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default Reviews;
