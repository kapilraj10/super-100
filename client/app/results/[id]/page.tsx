"use client";
import React, { FC, useState } from "react";
import Protected from "../../hooks/useProtected";
import Heading from "../../../app/utils/Heading";
import Header from "../../../app/components/Header";
import Footer from "../../../app/components/Footer";
import Loader from "../../../app/components/Loader/Loader";
import { styles } from "../../../app/styles/style";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  useGetAttemptQuery,
  useGetQuizQuery,
} from "@/redux/features/quiz/quizzesApi";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

type Props = { params: { id: string } };

const ResultPage: FC<Props> = ({ params }) => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const [showReview, setShowReview] = useState(false);

  const { data, isLoading } = useGetAttemptQuery(params.id);
  const attempt = data?.attempt;

  // fetch full quiz for review explanations (only needed when reviewing)
  const attemptQuizId = attempt?.quiz?._id || attempt?.quiz;
  const shouldFetchReview = showReview && !!attempt && attempt.status === "completed";
  const quizIdForReview = typeof attemptQuizId === "string" ? attemptQuizId : "";
  const { data: quizData } = useGetQuizQuery(quizIdForReview, {
    skip: !shouldFetchReview || !quizIdForReview,
  });

  if (isLoading) {
    return (
      <div className="min-h-screen">
        <Protected>
          <Heading title="Result - ELearning" description="Quiz result" keywords="Result" />
          <Header open={open} setOpen={setOpen} activeItem={99} setRoute={setRoute} route={route} />
          <Loader />
        </Protected>
      </div>
    );
  }

  if (!attempt || attempt.status !== "completed") {
    return (
      <div className="min-h-screen">
        <Protected>
          <Heading title="Result - ELearning" description="Quiz result" keywords="Result" />
          <Header open={open} setOpen={setOpen} activeItem={99} setRoute={setRoute} route={route} />
          <div className="text-center py-24 font-Poppins text-black/60 dark:text-white/60">
            This attempt has not been completed yet.
          </div>
          <Footer />
        </Protected>
      </div>
    );
  }

  const passed = attempt.percentage >= 40;
  const questions: any[] = quizData?.quiz?.questions ?? [];
  const answersByIndex: Record<number, number> = {};
  (attempt.answers ?? []).forEach((a: any) => {
    answersByIndex[a.questionIndex] = a.selectedIndex;
  });

  return (
    <div className="min-h-screen">
      <Protected>
        <Heading
          title={`Result - ${attempt.quiz?.title ?? "Quiz"} | ELearning`}
          description="Your quiz result"
          keywords="Result"
        />
        <Header open={open} setOpen={setOpen} activeItem={99} setRoute={setRoute} route={route} />

        <div className="mx-auto max-w-[760px] px-4 py-10">
          {/* hero */}
          <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 text-center border border-black/5 dark:border-white/10 shadow-sm mb-6">
            <div
              className={`inline-flex items-center justify-center w-28 h-28 rounded-full mb-4 ${
                passed ? "bg-green-100 dark:bg-green-500/15" : "bg-red-100 dark:bg-red-500/15"
              }`}
            >
              <span
                className={`font-Poppins font-bold text-[26px] ${
                  passed ? "text-green-600 dark:text-green-400" : "text-red-600 dark:text-red-400"
                }`}
              >
                {Math.round(attempt.percentage)}%
              </span>
            </div>
            <h1 className="font-Poppins font-bold text-black dark:text-white text-[22px] mb-1">
              {attempt.quiz?.title}
            </h1>
            <p className="font-Poppins text-black/50 dark:text-white/50 mb-6">
              {passed ? "Well done — keep it up!" : "Keep practicing to improve."}
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Score", value: `${attempt.score}/${attempt.totalMarks}` },
                { label: "Correct", value: attempt.correctCount },
                { label: "Wrong", value: attempt.wrongCount },
                { label: "Skipped", value: attempt.skippedCount },
              ].map((item) => (
                <div key={item.label} className="rounded-xl bg-black/[0.03] dark:bg-white/5 p-3">
                  <div className="font-Poppins font-bold text-[#2190ff]">{item.value}</div>
                  <div className="text-[12px] font-Poppins text-black/50 dark:text-white/50">
                    {item.label}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 justify-center mb-10">
            <button onClick={() => setShowReview((s) => !s)} className={styles.button}>
              {showReview ? "Hide Review" : "Review Answers"}
            </button>
            <Link href="/quizzes" className="flex items-center px-6 rounded-full border border-[#2190ff] text-[#2190ff] min-h-[45px] font-Poppins font-semibold hover:bg-[#2190ff]/10 transition">
              Practice More
            </Link>
          </div>

          {/* review section */}
          {showReview && (
            <div className="space-y-4 pb-8">
              {questions.map((q, qi) => {
                const selected = answersByIndex[qi];
                const isCorrect = selected === q.correctAnswer;
                return (
                  <div
                    key={qi}
                    className="bg-white dark:bg-slate-900 rounded-xl p-5 border border-black/5 dark:border-white/10"
                  >
                    <div className="flex items-start gap-3 mb-3">
                      <span
                        className={`shrink-0 mt-0.5 inline-flex items-center justify-center w-6 h-6 rounded-full text-white text-[12px] font-bold ${
                          selected === undefined
                            ? "bg-gray-400"
                            : isCorrect
                              ? "bg-green-600"
                              : "bg-red-500"
                        }`}
                      >
                        {qi + 1}
                      </span>
                      <p className="font-Poppins font-medium text-black dark:text-white whitespace-pre-wrap">
                        {q.questionText}
                      </p>
                    </div>
                    <div className="space-y-1.5 pl-9 mb-2">
                      {(q.options ?? []).map((opt: string, oi: number) => (
                        <div
                          key={oi}
                          className={`text-[13.5px] font-Poppins rounded-lg px-3 py-2 ${
                            oi === q.correctAnswer
                              ? "bg-green-100 dark:bg-green-500/15 text-green-700 dark:text-green-300 font-semibold"
                              : oi === selected
                                ? "bg-red-100 dark:bg-red-500/15 text-red-600 dark:text-red-300 line-through"
                                : "text-black/60 dark:text-white/60"
                          }`}
                        >
                          {LETTERS[oi]}. {opt}
                        </div>
                      ))}
                      {selected === undefined && (
                        <p className="text-[12.5px] font-Poppins text-gray-400 italic">Not attempted</p>
                      )}
                    </div>
                    {q.explanation && (
                      <p className="pl-9 text-[13px] font-Poppins text-black/60 dark:text-white/60 bg-blue-50 dark:bg-blue-500/10 rounded-lg p-3">
                        💡 {q.explanation}
                      </p>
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
