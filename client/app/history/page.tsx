"use client";
import React, { FC, useState } from "react";
import Protected from "../hooks/useProtected";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import { useRouter } from "next/navigation";
import { useGetMyAttemptsQuery } from "@/redux/features/quiz/quizzesApi";
import { TableSkeleton } from "../components/ui/Skeleton";
import EmptyState from "../components/ui/EmptyState";
import Badge from "../components/ui/Badge";
import { FiClock, FiList, FiChevronLeft, FiChevronRight } from "react-icons/fi";

type Props = {};

const HistoryPage: FC<Props> = () => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const [page, setPage] = useState(1);
  const { data, isLoading } = useGetMyAttemptsQuery({ page, limit: 10 });

  const attempts: any[] = data?.attempts ?? [];
  const pagination = data?.pagination;
  const totalPages = Math.max(
    1,
    Math.ceil((pagination?.total ?? 1) / (pagination?.limit ?? 10)),
  );

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Protected>
        <Heading
          title="My History - Super100"
          description="All your past quiz attempts"
          keywords="History,Attempts"
        />
        <Header open={open} setOpen={setOpen} activeItem={99} setRoute={setRoute} route={route} />

        <main className="container-main py-10">
          <div className="flex items-center gap-3 mb-8">
            <div className="w-11 h-11 rounded-2xl bg-brand-50 dark:bg-brand-950/50 flex items-center justify-center">
              <FiList size={20} className="text-brand-600 dark:text-brand-400" />
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-Josefin text-surface-900 dark:text-white">
              My Quiz History
            </h1>
          </div>

          {isLoading ? (
            <TableSkeleton rows={8} cols={3} />
          ) : attempts.length === 0 ? (
            <EmptyState
              icon={<FiList size={28} />}
              title="No quiz attempts yet"
              description={
                <>You haven&apos;t taken any quizzes yet.{" "}
                  <a href="/quizzes" className="text-brand-600 font-semibold hover:underline">
                    Start one now
                  </a>
                </>
              }
            />
          ) : (
            <>
              <div className="rounded-3xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 overflow-hidden mb-6">
                {attempts.map((attempt, idx) => {
                  const completed = attempt.status === "completed";
                  const percentage = attempt.percentage ?? 0;
                  return (
                    <button
                      key={attempt._id}
                      onClick={() => router.push(`/results/${attempt._id}`)}
                      disabled={!completed}
                      className={`w-full text-left flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b last:border-b-0 transition-colors ${
                        completed
                          ? "hover:bg-surface-50 dark:hover:bg-surface-800/50"
                          : "opacity-60 cursor-not-allowed"
                      } ${idx % 2 !== 0 ? "bg-surface-50/50 dark:bg-surface-800/20" : ""}`}
                    >
                      <div className="min-w-0">
                        <h3 className="font-Poppins font-semibold text-surface-900 dark:text-white text-[15.5px] mb-0.5 truncate">
                          {attempt.quiz?.title ?? "Quiz"}
                        </h3>
                        <p className="font-Poppins text-[12.5px] text-surface-400 flex items-center gap-1.5">
                          {new Date(
                            attempt.completedAt || attempt.createdAt,
                          ).toLocaleString()}
                          <span>·</span>
                          {completed ? (
                            <>
                              <FiClock size={12} />
                              {Math.floor((attempt.timeTaken || 0) / 60)}m taken
                            </>
                          ) : (
                            "In progress"
                          )}
                        </p>
                      </div>
                      {completed ? (
                        <Badge variant={percentage >= 40 ? "success" : "danger"}>
                          {attempt.score}/{attempt.totalMarks}
                        </Badge>
                      ) : (
                        <span className="shrink-0 font-Poppins font-bold text-[14px] px-3 py-1.5 rounded-full bg-surface-50 dark:bg-surface-800 text-surface-400">
                          …
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-4 pt-2 pb-8">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1}
                    className="inline-flex items-center gap-1.5 font-Poppins px-4 py-2 rounded-full border border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 disabled:opacity-40 transition-all text-sm"
                  >
                    <FiChevronLeft size={15} /> Prev
                  </button>
                  <span className="font-Poppins text-sm text-surface-500 dark:text-surface-400">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    onClick={() => setPage((p) => p + 1)}
                    disabled={page >= totalPages}
                    className="inline-flex items-center gap-1.5 font-Poppins px-4 py-2 rounded-full border border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-300 hover:bg-surface-50 dark:hover:bg-surface-800 disabled:opacity-40 transition-all text-sm"
                  >
                    Next <FiChevronRight size={15} />
                  </button>
                </div>
              )}
            </>
          )}
        </main>
        <Footer />
      </Protected>
    </div>
  );
};

export default HistoryPage;