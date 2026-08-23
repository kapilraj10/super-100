"use client";
import React, { FC, useEffect, useState } from "react";
import Protected from "../hooks/useProtected";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Loader from "../components/Loader/Loader";
import { styles } from "../styles/style";
import Link from "next/link";
import {
  useGetQuizCategoriesQuery,
  useGetQuizzesQuery,
} from "@/redux/features/quiz/quizzesApi";

type Props = {};

const QuizzesPage: FC<Props> = (props) => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const [category, setCategory] = useState("All");
  const { data } = useGetQuizCategoriesQuery(undefined, {});
  const { data: quizzesData, isLoading } = useGetQuizzesQuery(
    category === "All" ? {} : { category },
  );

  const quizzes: any[] = quizzesData?.quizzes ?? [];
  const categories: string[] = [
    "All",
    ...((data?.categories ?? []) as string[]),
  ];

  return (
    <div className="min-h-screen">
      <Protected>
        <Heading
          title={`Quizzes - ELearning`}
          description="Practice quizzes for your entrance exam preparation"
          keywords="Quiz,Practice,CEE"
        />
        <Header
          open={open}
          setOpen={setOpen}
          activeItem={5}
          setRoute={setRoute}
          route={route}
        />
        <div className="mx-auto max-w-[1200px] px-4 py-8">
          <h1 className={`${styles.title} !text-[28px]`}>Practice Quizzes</h1>

          <div className="flex flex-wrap gap-2 justify-center py-6">
            {categories.map((cat) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-4 py-2 rounded-full font-Poppins text-[14px] border transition ${
                  category === cat
                    ? "bg-[#2190ff] text-white border-[#2190ff]"
                    : "border-black/10 dark:border-white/20 text-black dark:text-white hover:bg-black/5 dark:hover:bg-white/10"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {isLoading ? (
            <Loader />
          ) : quizzes.length === 0 ? (
            <p className="text-center font-Poppins text-black/60 dark:text-white/60 py-10">
              No quizzes found in this category yet.
            </p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 pb-8">
              {quizzes.map((quiz) => (
                <Link
                  key={quiz._id}
                  href={`/quizzes/${quiz._id}`}
                  className="block bg-white dark:bg-slate-900 rounded-xl p-5 border border-black/5 dark:border-white/10 shadow-sm hover:shadow-md hover:-translate-y-0.5 transition"
                >
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-[12px] font-Poppins px-3 py-1 rounded-full bg-[#2190ff]/10 text-[#2190ff] font-semibold">
                      {quiz.category}
                    </span>
                    {quiz.isPremium && (
                      <span className="text-[11px] font-Poppins px-2 py-1 rounded-full bg-amber-400/20 text-amber-600 dark:text-amber-300 font-semibold">
                        PRO
                      </span>
                    )}
                  </div>
                  <h3 className="font-Poppins font-semibold text-black dark:text-white text-[17px] mb-1">
                    {quiz.title}
                  </h3>
                  <p className="font-Poppins text-[13.5px] text-black/60 dark:text-white/60 line-clamp-2 mb-4">
                    {quiz.description || "Test your knowledge."}
                  </p>
                  <div className="flex items-center justify-between text-[13px] font-Poppins text-black/50 dark:text-white/50">
                    <span>{quiz.questionCount} questions</span>
                    <span className="font-semibold text-[#2190ff]">
                      Start →
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
        <Footer />
      </Protected>
    </div>
  );
};

export default QuizzesPage;
