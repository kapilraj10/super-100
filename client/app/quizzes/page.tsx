"use client";
import React, { FC, useState } from "react";
import Protected from "../hooks/useProtected";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useGetQuizCategoriesQuery, useGetQuizzesQuery } from "@/redux/features/quiz/quizzesApi";
import QuizCard from "../components/Quiz/QuizCard";
import { QuizCardSkeleton } from "../components/ui/Skeleton";
import EmptyState from "../components/ui/EmptyState";
import ErrorState from "../components/ui/ErrorState";
import { FiSearch, FiTarget, FiX } from "react-icons/fi";

type Props = {};
const PAGE_SIZE = 9;

const QuizzesPage: FC<Props> = () => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const [category, setCategory] = useState("All");
  const [unit, setUnit] = useState("All");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const { data } = useGetQuizCategoriesQuery(undefined, {
    refetchOnMountOrArgChange: true,
    refetchOnReconnect: true,
  });
  const {
    data: quizzesData,
    isLoading,
    isError,
    error,
    refetch,
  } = useGetQuizzesQuery(category === "All" ? {} : { category }, {
    refetchOnMountOrArgChange: true,
    refetchOnFocus: false,
    refetchOnReconnect: true,
  });

  const quizzes: any[] = quizzesData?.quizzes ?? [];
  const categories: string[] = ["All", ...((data?.categories ?? []) as string[])];
  // only units that have a quiz right now, within the chosen category
  const units: string[] =
    category === "All"
      ? []
      : Array.from(new Set(quizzes.map((q) => q.unit).filter(Boolean)));
  const unitQuizzes = units.includes(unit)
    ? quizzes.filter((q) => q.unit === unit)
    : quizzes;
  const query = search.trim().toLowerCase();
  const visibleQuizzes = query
    ? unitQuizzes.filter((q) =>
        [q.title, q.unit, q.category, q.description]
          .filter(Boolean)
          .some((field) => String(field).toLowerCase().includes(query))
      )
    : unitQuizzes;
  const totalPages = Math.max(1, Math.ceil(visibleQuizzes.length / PAGE_SIZE));
  const paginatedQuizzes = visibleQuizzes.slice(
    (page - 1) * PAGE_SIZE,
    page * PAGE_SIZE
  );

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Protected>
        <Heading
          title="Quizzes"
          description="Timed practice quizzes for CEE medical entrance preparation."
          keywords="Quiz,Practice,CEE,NEET,MBBS"
        />
        <Header open={open} setOpen={setOpen} activeItem={5} setRoute={setRoute} route={route} />
        <main className="container-main py-10">
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400 text-xs font-semibold font-Poppins mb-4">
              <FiTarget size={14} />
              Practice
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold font-Josefin text-navy dark:text-white">
              <span className="text-gradient">Quizzes</span>
            </h1>
            <p className="mt-3 text-surface-500 dark:text-surface-400 font-Poppins max-w-xl mx-auto">
              Test your knowledge with subject-wise quizzes and timed, exam-style mock tests.
            </p>
          </div>

          {/* Search */}
          <div className="relative max-w-md mx-auto mb-5">
            <FiSearch className="absolute left-3.5 top-1/2 -translate-y-1/2 text-surface-400" size={16} />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search quizzes, units, subjects…"
              className="w-full h-11 pl-10 pr-10 rounded-xl bg-surface-50 dark:bg-surface-800 border border-surface-200 dark:border-surface-700 outline-none text-navy dark:text-white font-Poppins text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10"
            />
            {search && (
              <button
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-surface-400 hover:text-surface-600"
              >
                <FiX size={15} />
              </button>
            )}
          </div>

          {/* Categories */}
          <div className={`flex flex-wrap gap-2 justify-center ${units.length ? "mb-4" : "mb-10"}`}>
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => {
                  setCategory(cat);
                  setUnit("All");
                  setPage(1);
                }}
                className={`px-4 py-2 rounded-full font-Poppins text-sm font-medium transition-all ${
                  category === cat
                    ? "bg-brand-600 text-white shadow-brand"
                    : "border border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Units */}
          {units.length > 0 && (
            <div className="flex flex-wrap gap-2 justify-center mb-10">
              {["All", ...units].map((u) => (
                <button
                  key={u}
                  onClick={() => {
                    setUnit(u);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-full font-Poppins text-[13px] font-medium transition-all ${
                    unit === u
                      ? "bg-accent-600 text-white"
                      : "border border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800"
                  }`}
                >
                  {u === "All" ? "All units" : u}
                </button>
              ))}
            </div>
          )}

          {isError ? (
            <ErrorState
              title="Couldn't load quizzes"
              description={(error as any)?.data?.message || "Could not reach the server. Check your connection and try again."}
              onRetry={refetch}
            />
          ) : isLoading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pb-8">
              {Array.from({ length: 6 }).map((_, i) => (
                <QuizCardSkeleton key={i} />
              ))}
            </div>
          ) : quizzes.length === 0 ? (
            <EmptyState
              icon={<FiTarget size={28} />}
              title="No quizzes found"
              description="There are no quizzes in this category yet. Try another category."
            />
          ) : visibleQuizzes.length === 0 ? (
            <EmptyState
              icon={<FiSearch size={28} />}
              title="No matching quizzes"
              description={query ? `Nothing matches "${search.trim()}". Try another word.` : "Try another unit."}
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pb-8">
              {paginatedQuizzes.map((quiz) => (
                <QuizCard key={quiz._id} quiz={quiz} />
              ))}
            </div>
          )}

          {!isLoading && !isError && visibleQuizzes.length > PAGE_SIZE && (
            <div className="flex items-center justify-between gap-3 pb-8 text-[13px] text-surface-500">
              <span>
                Showing {(page - 1) * PAGE_SIZE + 1}–
                {Math.min(page * PAGE_SIZE, visibleQuizzes.length)} of{" "}
                {visibleQuizzes.length} quizzes
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  className="px-3 py-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 disabled:opacity-40"
                  aria-label="Previous quiz page"
                >
                  Previous
                </button>
                <span className="px-2" aria-live="polite">
                  {page}/{totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                  className="px-3 py-1.5 rounded-lg hover:bg-surface-100 dark:hover:bg-surface-800 disabled:opacity-40"
                  aria-label="Next quiz page"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </main>
        <Footer />
      </Protected>
    </div>
  );
};

export default QuizzesPage;