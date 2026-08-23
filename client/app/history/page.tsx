"use client";
import React, { FC, useState } from "react";
import Protected from "../hooks/useProtected";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Loader from "../components/Loader/Loader";
import { styles } from "../styles/style";
import { useRouter } from "next/navigation";
import { useGetMyAttemptsQuery } from "@/redux/features/quiz/quizzesApi";

type Props = {};

const HistoryPage: FC<Props> = (props) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const [page, setPage] = useState(1);
  const { data, isLoading } = useGetMyAttemptsQuery({ page, limit: 10 });

  const attempts: any[] = data?.attempts ?? [];
  const pagination = data?.pagination;
  const totalPages = Math.max(1, Math.ceil((pagination?.total ?? 1) / (pagination?.limit ?? 10)));

  return (
    <div className="min-h-screen">
      <Protected>
        <Heading
          title={`My History - ELearning`}
          description="All your past quiz attempts"
          keywords="History,Attempts"
        />
        <Header
          open={open}
          setOpen={setOpen}
          activeItem={99}
          setRoute={setRoute}
          route={route}
        />
        <div className="mx-auto max-w-[900px] px-4 py-8">
          <h1 className={`${styles.title} !text-[28px]`}>My Quiz History</h1>
          {isLoading ? (
            <Loader />
          ) : attempts.length === 0 ? (
            <p className="text-center font-Poppins text-black/60 dark:text-white/60 py-12">
              You haven&apos;t taken any quizzes yet.{" "}
              <a href="/quizzes" className="text-[#2190ff] font-semibold">
                Start one now →
              </a>
            </p>
          ) : (
            <>
              <div className="space-y-3 pb-6">
                {attempts.map((attempt) => {
                  const completed = attempt.status === "completed";
                  return (
                    <button
                      key={attempt._id}
                      onClick={() => router.push(`/results/${attempt._id}`)}
                      disabled={!completed}
                      className="w-full text-left bg-white dark:bg-slate-900 rounded-xl p-4 border border-black/5 dark:border-white/10 shadow-sm hover:shadow-md transition disabled:opacity-60"
                    >
                      <div className="flex items-center justify-between gap-4">
                        <div>
                          <h3 className="font-Poppins font-semibold text-black dark:text-white text-[15.5px] mb-0.5">
                            {attempt.quiz?.title ?? "Quiz"}
                          </h3>
                          <p className="font-Poppins text-[12.5px] text-black/50 dark:text-white/50">
                            {new Date(
                              attempt.completedAt || attempt.createdAt,
                            ).toLocaleString()}
                            {" · "}
                            {completed
                              ? `${Math.floor((attempt.timeTaken || 0) / 60)}m taken`
                              : "In progress"}
                          </p>
                        </div>
                        <span
                          className={`shrink-0 font-Poppins font-bold text-[14px] px-3 py-1.5 rounded-full ${
                            !completed
                              ? "bg-black/5 dark:bg-white/10 text-black/50 dark:text-white/50"
                              : attempt.percentage >= 40
                                ? "bg-green-100 text-green-700 dark:bg-green-500/15 dark:text-green-300"
                                : "bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-300"
                          }`}
                        >
                          {completed ? `${attempt.score}/${attempt.totalMarks}` : "…"}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              {(pagination?.total ?? 0) > (pagination?.limit ?? 10) && (
                <div className="flex items-center justify-center gap-4 pt-2">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="font-Poppins px-4 py-2 rounded-full border border-black/10 dark:border-white/20 text-black dark:text-white disabled:opacity-40"
                  >
                    Prev
                  </button>
                  <span className="font-Poppins text-black/60 dark:text-white/60">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    onClick={() => setPage((p) => p + 1)}
                    disabled={page >= totalPages}
                    className="font-Poppins px-4 py-2 rounded-full border border-black/10 dark:border-white/20 text-black dark:text-white disabled:opacity-40"
                  >
                    Next
                  </button>
                </div>
              )}
            </>
          )}
        </div>
        <Footer />
      </Protected>
    </div>
  );
};

export default HistoryPage;
