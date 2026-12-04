"use client";
import {
  useGetAllSubjectsQuery,
  useGetUsersAllCoursesQuery,
} from "@/redux/features/courses/coursesApi";
import { useGetHeroDataQuery } from "@/redux/features/layout/layoutApi";
import React, { useEffect, useState } from "react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import CourseCard from "../components/Course/CourseCard";
import SubjectCard from "../components/Course/SubjectCard";
import { CourseCardSkeleton } from "../components/ui/Skeleton";
import EmptyState from "../components/ui/EmptyState";
import ErrorState from "../components/ui/ErrorState";
import { FiSearch, FiBookOpen } from "react-icons/fi";
import type { PublicCourseSummary } from "@/app/lib/publicCourses";

type Props = {
  initialCourses: PublicCourseSummary[];
  initialSearch: string;
  initialView: "courses" | "subjects";
};

const Page = ({ initialCourses, initialSearch, initialView }: Props) => {
  const search = initialSearch || null;
  const {
    data,
    isLoading: isCatalogLoading,
    isError: isCatalogError,
    refetch,
  } = useGetUsersAllCoursesQuery(undefined, {});
  const { data: categoriesData } = useGetHeroDataQuery("Categories", {});
  const [route, setRoute] = useState("Login");
  const [open, setOpen] = useState(false);
  const [courses, setCourses] = useState<any[]>(initialCourses);
  const [category, setCategory] = useState("All");
  const [query, setQuery] = useState(initialSearch);
  // course-wise or subject-wise listing
  const [view, setView] = useState<"courses" | "subjects">(initialView);
  const {
    data: subjectsData,
    isLoading: subjectsLoading,
    isError: subjectsError,
    refetch: refetchSubjects,
  } = useGetAllSubjectsQuery(undefined, { skip: view !== "subjects" });

  const subjects = (subjectsData?.subjects ?? []).filter((item: any) => {
    if (category !== "All" && item.categories !== category) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        item.subject.toLowerCase().includes(q) ||
        item.courseName.toLowerCase().includes(q)
      );
    }
    return true;
  });

  useEffect(() => {
    let filtered = data?.courses ?? initialCourses;
    if (category !== "All") {
      filtered = filtered.filter((item: any) => item.categories === category);
    }
    if (search) {
      filtered = filtered.filter((item: any) =>
        item.name.toLowerCase().includes(search.toLowerCase())
      );
    }
    setCourses(filtered);
  }, [data, initialCourses, category, search]);

  const categories = categoriesData?.layout?.categories;

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (query.trim()) {
      window.location.href = `/courses?title=${encodeURIComponent(query)}${
        view === "subjects" ? "&view=subjects" : ""
      }`;
    }
  };

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Header route={route} setRoute={setRoute} open={open} setOpen={setOpen} activeItem={1} />

      <main className="container-main py-10 min-h-[60vh]">
        {/* Header + search */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400 text-xs font-semibold font-Poppins mb-4">
            <FiBookOpen size={14} />
            Course catalog
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold font-Josefin text-navy dark:text-white">
            Explore our <span className="text-gradient">courses</span>
          </h1>
          <div className="mt-6 max-w-xl mx-auto">
            <form onSubmit={handleSearch} className="relative">
              <FiSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-surface-400" size={18} />
              <input
                type="search"
                placeholder={view === "subjects" ? "Search subjects…" : "Search courses…"}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                className="w-full h-12 pl-12 pr-4 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border border-surface-200 dark:border-surface-700 rounded-2xl outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10 text-navy dark:text-white placeholder:text-surface-400"
              />
            </form>
          </div>
        </div>

        {/* course-wise / subject-wise toggle */}
        <div className="flex justify-center mb-6">
          <div className="inline-flex p-1 rounded-2xl bg-surface-100 dark:bg-surface-800">
            {(["courses", "subjects"] as const).map((v) => (
              <button
                key={v}
                onClick={() => setView(v)}
                className={`px-5 py-2 rounded-xl font-Poppins text-sm font-semibold transition-all ${
                  view === v
                    ? "bg-white dark:bg-surface-900 text-brand-600 shadow-soft"
                    : "text-surface-500 dark:text-surface-400"
                }`}
              >
                {v === "courses" ? "Full courses" : "By subject"}
              </button>
            ))}
          </div>
        </div>

        {/* Category filters */}
        <div className="flex flex-wrap gap-2 justify-center mb-10">
          <button
            onClick={() => {
              setCategory("All");
              if (search) window.location.href = "/courses";
            }}
            className={`px-4 py-2 rounded-full font-Poppins text-sm font-medium transition-all ${
              category === "All"
                ? "bg-brand-600 text-white shadow-brand"
                : "border border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800"
            }`}
          >
            All
          </button>
          {categories?.map((item: any, index: number) => (
            <button
              key={index}
              onClick={() => setCategory(item.title)}
              className={`px-4 py-2 rounded-full font-Poppins text-sm font-medium transition-all ${
                category === item.title
                  ? "bg-brand-600 text-white shadow-brand"
                  : "border border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800"
              }`}
            >
              {item.title}
            </button>
          ))}
        </div>

        {view === "subjects" ? (
          subjectsLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {Array.from({ length: 6 }).map((_, i) => (
                <CourseCardSkeleton key={i} />
              ))}
            </div>
          ) : subjectsError ? (
            <ErrorState
              title="Couldn't load subjects"
              description="Please check your connection and try again."
              onRetry={refetchSubjects}
            />
          ) : subjects.length === 0 ? (
            <EmptyState
              icon={<FiSearch size={28} />}
              title="No subjects found"
              description={
                search
                  ? "No subjects match your search. Try a different keyword."
                  : "No subjects are sold separately in this category yet."
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 pb-12">
              {subjects.map((item: any) => (
                <SubjectCard item={item} key={`${item.courseId}-${item.subject}`} />
              ))}
            </div>
          )
        ) : isCatalogLoading && initialCourses.length === 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <CourseCardSkeleton key={i} />
            ))}
          </div>
        ) : isCatalogError && initialCourses.length === 0 ? (
          <ErrorState
            title="Couldn't load courses"
            description="Please check your connection and try again."
            onRetry={refetch}
          />
        ) : courses && courses.length === 0 ? (
          <EmptyState
            icon={<FiSearch size={28} />}
            title={search ? "No courses found" : "No courses in this category"}
            description={
              search
                ? "No courses match your search. Try a different keyword."
                : "There are no courses in this category yet. Try another category."
            }
          />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6 pb-12">
            {courses?.map((item: any, index: number) => (
              <CourseCard item={item} key={index} />
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default Page;