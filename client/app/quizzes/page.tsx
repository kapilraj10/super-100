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
import { FiTarget } from "react-icons/fi";

type Props = {};

const QuizzesPage: FC<Props> = () => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const [category, setCategory] = useState("All");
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

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Protected>
        <Heading
          title="Mock Tests - Super100"
          description="Practice quizzes for your medical entrance exam preparation"
          keywords="Quiz,Practice,CEE,NEET,MBBS"
        />
        <Header open={open} setOpen={setOpen} activeItem={5} setRoute={setRoute} route={route} />
        <main className="container-main py-10">
          <div className="text-center mb-8">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400 text-xs font-semibold font-Poppins mb-4">
              <FiTarget size={14} />
              Practice & Improve
            </div>
            <h1 className="text-3xl sm:text-4xl font-bold font-Josefin text-surface-900 dark:text-white">
              Mock Tests & <span className="text-gradient">Quizzes</span>
            </h1>
            <p className="mt-3 text-surface-500 dark:text-surface-400 font-Poppins max-w-xl mx-auto">
              Test your knowledge with subject-wise quizzes and realistic exam simulations
            </p>
          </div>

          {/* Categories */}
          <div className="flex flex-wrap gap-2 justify-center mb-10">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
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

          {isError ? (
            <ErrorState
              title="Failed to load quizzes"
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
              description="No quizzes found in this category yet. Try another category."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pb-8">
              {quizzes.map((quiz) => (
                <QuizCard key={quiz._id} quiz={quiz} />
              ))}
            </div>
          )}
        </main>
        <Footer />
      </Protected>
    </div>
  );
};

export default QuizzesPage;