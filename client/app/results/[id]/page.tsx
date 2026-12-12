"use client";
import React, { FC, useState } from "react";
import Protected from "../../hooks/useProtected";
import Heading from "../../../app/utils/Heading";
import Header from "../../../app/components/Header";
import Footer from "../../../app/components/Footer";
import Link from "next/link";
import { useGetAttemptQuery } from "@/redux/features/quiz/quizzesApi";
import { Skeleton } from "../../../app/components/ui/Skeleton";
import {
  FiCheckCircle,
  FiXCircle,
  FiMinusCircle,
  FiClock,
  FiAward,
  FiTrendingUp,
  FiTarget,
  FiChevronDown,
} from "react-icons/fi";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

type Props = { params: { id: string } };

const ResultPage: FC<Props> = ({ params }) => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const [showReview, setShowReview] = useState(true);

  const { data, isLoading, isError, refetch } = useGetAttemptQuery(params.id);
  const attempt = data?.attempt;


  if (isLoading) {
    return (
      <div className="min-h-screen bg-white dark:bg-surface-900">
        <Protected>
          <Heading title="Quiz result" description="Your quiz result and answer review." keywords="Result" />
          <Header open={open} setOpen={setOpen} activeItem={99} setRoute={setRoute} route={route} />
          <div className="container-narrow py-10 space-y-6">
            <Skeleton className="h-80 w-full rounded-2xl" />
          </div>
          <Footer />
        </Protected>
      </div>
    );
  }

  if (!attempt || attempt.status !== "completed") {
    return (
      <div className="min-h-screen bg-white dark:bg-surface-900">
        <Protected>
          <Heading title="Quiz result" description="Your quiz result and answer review." keywords="Result" />
          <Header open={open} setOpen={setOpen} activeItem={99} setRoute={setRoute} route={route} />
          <div className="container-narrow py-24 text-center font-Poppins text-surface-500">
            {isError ? (
              <>
                <p>Couldn’t load your result. Check your connection and retry.</p>
                <button className="mt-4 underline" onClick={() => void refetch()}>Retry</button>
              </>
            ) : "This attempt has not been completed yet."}
          </div>
          <Footer />
        </Protected>
      </div>
    );
  }

  const passed = attempt.percentage >= 40;
  // the attempt API returns a per-question review (selected + correct answer,
  // explanation) for completed attempts; the public quiz API hides answers
  const questions: any[] = attempt.review ?? [];

  const timeTaken = attempt.timeTaken || 0;
  const minutes = Math.floor(timeTaken / 60);
  const seconds = timeTaken % 60;

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Protected>
        <Heading
          title={`Result: ${attempt.quiz?.title ?? "Quiz"}`}
          description="Your quiz result and answer review."
          keywords="Result"
        />
        <Header open={open} setOpen={setOpen} activeItem={99} setRoute={setRoute} route={route} />

        <div className="container-narrow py-10">
          {/* Score hero */}
          <div className="relative overflow-hidden rounded-3xl bg-white dark:bg-surface-900 border border-surface-100 dark:border-surface-800 shadow-soft dark:shadow-none p-8 sm:p-10 text-center mb-6">
            <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-brand-500 via-emerald-500 to-brand-600" />
            <div
              className={`inline-flex items-center justify-center w-32 h-32 rounded-full border-8 mb-6 ${
                passed
                  ? "border-emerald-100 dark:border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/30"
                  : "border-red-100 dark:border-red-500/30 bg-red-50 dark:bg-red-950/30"
              }`}
            >
              <div>
                <p
                  className={`font-Poppins font-bold text-3xl ${
                    passed ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400"
                  }`}
                >
                  {Math.round(attempt.percentage)}%
                </p>
                <p className="text-[10px] font-Poppins uppercase tracking-wider text-surface-400 mt-0.5">
                  Score
                </p>
              </div>
            </div>
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-surface-50 dark:bg-surface-800 text-xs font-semibold font-Poppins text-surface-600 dark:text-surface-400 mb-3">
              <FiAward size={14} />
              {attempt.quiz?.title}
            </div>
            <h1 className="text-2xl font-bold text-navy dark:text-white font-Poppins mb-2">
              {passed ? "Well done! Keep it up." : "Keep practicing to improve."}
            </h1>
            <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins">
              {passed
                ? "You're on track. Review your answers and continue."
                : "Don't be discouraged. Review your weak areas and try again."}
            </p>

            {/* Stats grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-8">
              {[
                { icon: <FiAward size={16} />, label: "Score", value: `${attempt.score}/${attempt.totalMarks}`, color: "text-brand-600 bg-brand-50 dark:bg-brand-950/50" },
                { icon: <FiCheckCircle size={16} />, label: "Correct", value: attempt.correctCount, color: "text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50" },
                { icon: <FiXCircle size={16} />, label: "Wrong", value: attempt.wrongCount, color: "text-red-600 bg-red-50 dark:bg-red-950/50" },
                { icon: <FiClock size={16} />, label: "Time", value: `${minutes}m ${seconds}s`, color: "text-accent-600 bg-accent-50 dark:bg-accent-950/50" },
              ].map((item, i) => (
                <div key={i} className="rounded-xl bg-surface-50 dark:bg-surface-800/50 p-4">
                  <div className={`inline-flex items-center justify-center w-8 h-8 rounded-lg ${item.color} mb-2`}>
                    {item.icon}
                  </div>
                  <div className="font-Poppins font-bold text-navy dark:text-white text-lg">
                    {item.value}
                  </div>
                  <div className="text-[11px] font-Poppins text-surface-500 dark:text-surface-400">
                    {item.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* CTAs */}
          <div className="flex flex-wrap gap-3 justify-center mb-10">
            {questions.length > 0 && <button
              onClick={() => setShowReview((s) => !s)}
              className="inline-flex items-center justify-center gap-2 h-11 px-6 bg-brand-600 text-white text-sm font-semibold font-Poppins rounded-xl hover:bg-brand-700 transition-all active:scale-[0.98]"
            >
              <FiChevronDown size={16} className={showReview ? "rotate-180 transition-transform" : "transition-transform"} />
              {showReview ? "Hide Review" : "Review Answers"}
            </button>}
            <Link
              href="/quizzes"
              className="inline-flex items-center justify-center gap-2 h-11 px-6 border border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-300 text-sm font-semibold font-Poppins rounded-xl hover:bg-surface-50 dark:hover:bg-surface-800 transition-all"
            >
              <FiTarget size={16} />
              Practice More
            </Link>
            <Link
              href="/dashboard"
              className="inline-flex items-center justify-center gap-2 h-11 px-6 border border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-300 text-sm font-semibold font-Poppins rounded-xl hover:bg-surface-50 dark:hover:bg-surface-800 transition-all"
            >
              <FiTrendingUp size={16} />
              Go to Dashboard
            </Link>
          </div>

          {/* Review section */}
          {attempt.reviewUnavailable && (
            <p className="mb-6 text-center font-Poppins text-sm text-surface-500">
              Answer review is unavailable because the quiz questions have changed.
            </p>
          )}
          {showReview && questions.length > 0 && (
            <div className="space-y-4 pb-8">
              <h2 className="text-lg font-bold text-navy dark:text-white font-Poppins flex items-center gap-2">
                <FiTrendingUp size={18} className="text-brand-600" />
                Answer review
              </h2>
              {questions.map((q, qi) => {
                const selected: number | null = q.selectedIndex ?? null;
                const skipped = selected === null;
                const isCorrect = !skipped && selected === q.correctIndex;
                return (
                  <div
                    key={qi}
                    className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-5 overflow-hidden"
                  >
                    <div className="flex items-start gap-3 mb-3">
                      <span
                        className={`shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-lg text-white text-xs font-bold ${
                          skipped
                            ? "bg-surface-400"
                            : isCorrect
                              ? "bg-emerald-600"
                              : "bg-red-500"
                        }`}
                      >
                        {qi + 1}
                      </span>
                      <p className="font-Poppins font-medium text-navy dark:text-white whitespace-pre-wrap">
                        {q.questionText}
                      </p>
                    </div>
                    {q.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={q.image}
                        alt=""
                        className="ml-10 mb-3 max-h-[240px] max-w-[calc(100%-2.5rem)] rounded-xl border border-surface-100 dark:border-surface-800 bg-white"
                      />
                    )}
                    <div className="space-y-1.5 pl-10 mb-2">
                      {(q.options ?? []).map((opt: string, oi: number) => (
                        <div
                          key={oi}
                          className={`text-sm font-Poppins rounded-xl px-3.5 py-2.5 border ${
                            oi === q.correctIndex
                              ? "bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900 text-emerald-700 dark:text-emerald-300 font-semibold"
                              : oi === selected
                                ? "bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-900 text-red-600 dark:text-red-300 line-through"
                                : "border-surface-100 dark:border-surface-800 text-surface-600 dark:text-surface-400"
                          }`}
                        >
                          <span className="font-bold mr-2">{LETTERS[oi]}.</span>
                          {opt}
                          {q.optionImages?.[oi] && (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={q.optionImages[oi]}
                              alt={`Option ${LETTERS[oi]}`}
                              className="block mt-2 max-h-[120px] max-w-full rounded-lg bg-white"
                            />
                          )}
                        </div>
                      ))}
                      {skipped ? (
                        <p className="text-xs font-Poppins text-surface-400 italic pl-1">
                          Not attempted
                        </p>
                      ) : (
                        <p
                          className={`text-xs font-Poppins font-semibold pl-1 ${
                            isCorrect ? "text-emerald-600 dark:text-emerald-400" : "text-red-500 dark:text-red-400"
                          }`}
                        >
                          {isCorrect
                            ? "Correct"
                            : `Wrong. You chose ${LETTERS[selected as number]}, correct answer is ${LETTERS[q.correctIndex]}.`}
                        </p>
                      )}
                    </div>
                    {q.explanation && (
                      <div className="pl-10 mt-3">
                        <div className="text-sm font-Poppins text-surface-600 dark:text-surface-400 bg-brand-50 dark:bg-brand-950/30 border border-brand-100 dark:border-brand-950 rounded-xl p-3.5">
                          <span className="font-semibold text-brand-700 dark:text-brand-400">Explanation: </span>
                          {q.explanation}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
        <Footer />
      </Protected>
    </div>
  );
};

export default ResultPage;