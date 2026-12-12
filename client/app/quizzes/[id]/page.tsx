"use client";
import React, { FC, useEffect, useState, useTransition } from "react";
import Protected from "../../hooks/useProtected";
import useAuthState from "../../hooks/useAuthState";
import { readQuizDraft } from "../../components/Quiz/quizDraft";
import Heading from "../../../app/utils/Heading";
import Header from "../../../app/components/Header";
import Footer from "../../../app/components/Footer";
import { useRouter } from "next/navigation";
import { useGetQuizQuery } from "@/redux/features/quiz/quizzesApi";
import Badge from "../../../app/components/ui/Badge";
import EmptyState from "../../../app/components/ui/EmptyState";
import { Skeleton } from "../../../app/components/ui/Skeleton";
import { FiClock, FiList, FiLayers, FiShield, FiPlay, FiLock } from "react-icons/fi";
import { isMockClosed, mockNotice } from "../../../app/components/Quiz/mockNotice";

type Props = {
  params: { id: string };
};

const QuizDetailsPage: FC<Props> = ({ params }) => {
  const router = useRouter();
  const { user } = useAuthState();
  const userId = user?._id;
  const [hasDraft, setHasDraft] = useState(false);
  useEffect(() => {
    setHasDraft(Boolean(userId && readQuizDraft(`quiz-draft:${userId}:${params.id}`)));
  }, [userId, params.id]);
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const { data, isLoading, error } = useGetQuizQuery(params.id);
  const [starting, navigate] = useTransition();

  const quiz = data?.quiz;
  const closed = !!quiz && isMockClosed(quiz);
  const notice = quiz ? mockNotice(quiz) : null;

  const handleStart = () => {
    if (!starting && (!closed || hasDraft)) navigate(() => router.push(`/quizzes/${params.id}/take`));
  };

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Protected>
        <Heading
          title={quiz?.title ?? "Quiz"}
          description="Quiz details, rules and instructions."
          keywords="Quiz,Practice"
        />
        <Header open={open} setOpen={setOpen} activeItem={5} setRoute={setRoute} route={route} />

        <main className="container-narrow py-10">
          {isLoading ? (
            <div className="space-y-6">
              <Skeleton className="h-40 w-full rounded-2xl" />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 rounded-xl" />
                ))}
              </div>
            </div>
          ) : error || !quiz ? (
            <EmptyState
              title="Quiz not found"
              description="This quiz may have been removed or is no longer available."
            />
          ) : (
            <div>
              <div className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-8 shadow-soft dark:shadow-none">
                <div className="flex items-center gap-2 mb-4">
                  <Badge variant="info">{quiz.unit ? `${quiz.category} · ${quiz.unit}` : quiz.category}</Badge>
                  <Badge variant={quiz.difficulty === "easy" ? "success" : quiz.difficulty === "hard" ? "danger" : "warning"}>
                    {quiz.difficulty}
                  </Badge>
                  {quiz.isPremium && (
                    <Badge variant="warning">
                      <FiLock size={10} className="mr-1" /> Premium
                    </Badge>
                  )}
                </div>
                <h1 className="text-3xl font-bold font-Poppins text-navy dark:text-white mb-3">
                  {quiz.title}
                </h1>
                <p className="text-surface-500 dark:text-surface-400 font-Poppins mb-8">
                  {quiz.description || "Test your knowledge with this quiz."}
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
                  {[
                    { icon: <FiList size={18} />, label: "Questions", value: quiz.questionCount },
                    { icon: <FiClock size={18} />, label: "Duration", value: `${quiz.durationMinutes} min` },
                    { icon: <FiLayers size={18} />, label: "Total Marks", value: quiz.totalMarks },
                    { icon: <FiShield size={18} />, label: "Negative Marking", value: quiz.negativeMarking ? "Yes" : "No" },
                  ].map((item, i) => (
                    <div
                      key={i}
                      className="rounded-xl bg-surface-50 dark:bg-surface-800/50 p-4 text-center"
                    >
                      <div className="flex items-center justify-center gap-2 font-Poppins font-bold text-brand-600 text-lg mb-1">
                        {item.icon}
                        <span>{item.value}</span>
                      </div>
                      <div className="text-xs font-Poppins text-surface-500 dark:text-surface-400">
                        {item.label}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="mb-8">
                  <h2 className="text-lg font-semibold text-navy dark:text-white font-Poppins mb-3">
                    Instructions
                  </h2>
                  <ul className="space-y-2 font-Poppins text-sm text-surface-600 dark:text-surface-400">
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-500 mt-1.5 shrink-0" />
                      The timer starts as soon as you begin.
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-500 mt-1.5 shrink-0" />
                      Keep your connection active so the quiz can submit when time runs out.
                    </li>
                    <li className="flex items-start gap-2">
                      <span className="w-1.5 h-1.5 rounded-full bg-brand-500 mt-1.5 shrink-0" />
                      You can review explanations after submitting.
                    </li>
                  </ul>
                </div>

                {notice && (
                  <p className="mb-4 text-sm font-semibold text-amber-600 dark:text-amber-400 font-Poppins">
                    Mock Test · {notice}
                  </p>
                )}
                <button
                  onClick={handleStart}
                  disabled={starting || (closed && !hasDraft)}
                  className="inline-flex items-center justify-center gap-2 w-full sm:w-auto h-12 px-8 bg-brand-600 text-white text-sm font-semibold font-Poppins rounded-xl hover:bg-brand-700 transition-all shadow-brand hover:shadow-brand-lg active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <FiPlay size={16} />
                  {starting ? "Starting…" : hasDraft ? "Resume Quiz" : closed ? "Not available" : "Start Quiz"}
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

export default QuizDetailsPage;