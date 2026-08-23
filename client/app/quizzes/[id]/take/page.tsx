"use client";
import React, { FC, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Protected from "../../../hooks/useProtected";
import Heading from "../../../../app/utils/Heading";
import Header from "../../../../app/components/Header";
import Loader from "../../../../app/components/Loader/Loader";
import { styles } from "../../../../app/styles/style";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  useGetQuizQuery,
  useStartAttemptMutation,
  useSubmitAttemptMutation,
} from "@/redux/features/quiz/quizzesApi";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

const QuizTakePage: FC = () => {
  const router = useRouter();
  const params: any = useParams();
  const quizId = params?.id as string;

  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");

  const { data, isLoading } = useGetQuizQuery(quizId);
  const [startAttempt] = useStartAttemptMutation();
  const [submitAttempt, { isLoading: submitting }] = useSubmitAttemptMutation();

  const [attemptId, setAttemptId] = useState<string | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [current, setCurrent] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [showNavSheet, setShowNavSheet] = useState(false);
  const submittedRef = useRef(false);

  const quiz = data?.quiz;
  const questions: any[] = quiz?.questions ?? [];

  // begin/resume attempt once quiz loads
  useEffect(() => {
    if (!quiz || attemptId) return;
    let cancelled = false;
    void (async () => {
      try {
        const result = await startAttempt(quizId).unwrap();
        if (!cancelled) {
          setAttemptId(result.attempt._id);
          setSecondsLeft(result.attempt.timeRemaining ?? quiz.durationMinutes * 60);
          // restore saved answers when resuming
          const restored: Record<number, number> = {};
          (result.attempt.answers ?? []).forEach((a: any) => {
            restored[a.questionIndex] = a.selectedIndex;
          });
          setAnswers(restored);
        }
      } catch (err: any) {
        if (!cancelled) {
          toast.error(err?.data?.message || "Could not start the quiz.");
          router.push("/quizzes");
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quiz, quizId]);

  const handleSubmit = useCallback(async () => {
    if (!attemptId || submittedRef.current) return;
    submittedRef.current = true;
    const answerList = Object.entries(answers).map(([qi, sel]) => ({
      questionIndex: Number(qi),
      selectedIndex: sel,
    }));
    try {
      const result = await submitAttempt({
        attemptId,
        answers: answerList,
        timeTaken: undefined,
      }).unwrap();
      toast.success("Submitted!");
      router.push(`/results/${result.attempt._id}`);
    } catch (err: any) {
      submittedRef.current = false;
      toast.error(err?.data?.message || "Submission failed. Try again.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attemptId, answers]);

  // countdown + auto-submit
  useEffect(() => {
    if (secondsLeft === null || submittedRef.current) return;
    if (secondsLeft <= 0) {
      void handleSubmit();
      return;
    }
    const t = setTimeout(() => setSecondsLeft((s) => (s ?? 1) - 1), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft, handleSubmit]);

  const formatTime = (total: number) => {
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);
  const question = questions[current];

  const selectAnswer = (index: number) => {
    if (!question) return;
    setAnswers((prev) => ({ ...prev, [current]: index }));
  };

  if (isLoading || !quiz) {
    return (
      <div className="min-h-screen">
        <Protected>
          <Heading title="Quiz - ELearning" description="Taking quiz" keywords="Quiz" />
          <Header open={open} setOpen={setOpen} activeItem={99} setRoute={setRoute} route={route} />
          <Loader />
        </Protected>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <Protected>
        <Heading title={`${quiz.title} - ELearning`} description="Take quiz" keywords="Quiz" />
        {/* minimal chrome for focus mode */}
        <div className="sticky top-0 z-40 bg-white/90 dark:bg-slate-900/90 backdrop-blur border-b border-black/5 dark:border-white/10">
          <div className="mx-auto max-w-[900px] px-4 py-3 flex items-center justify-between gap-3">
            <button
              onClick={() => router.back()}
              className="font-Poppins text-[14px] text-black/60 dark:text-white/60 hover:text-[#2190ff]"
            >
              ← Exit
            </button>
            <h1 className="font-Poppins font-semibold text-black dark:text-white text-[15px] truncate flex-1 text-center">
              {quiz.title}
            </h1>
            <span
              className={`font-Poppins font-bold text-[16px] px-3 py-1 rounded-lg ${
                secondsLeft !== null && secondsLeft < 60
                  ? "bg-red-100 text-red-600 dark:bg-red-500/20 dark:text-red-300 animate-pulse"
                  : "bg-[#2190ff]/10 text-[#2190ff]"
              }`}
            >
              {secondsLeft === null ? "--:--" : formatTime(secondsLeft)}
            </span>
          </div>
          <div className="h-1 bg-black/5 dark:bg-white/10">
            <div
              className="h-1 bg-[#2190ff] transition-all"
              style={{
                width: `${questions.length ? ((current + 1) / questions.length) * 100 : 0}%`,
              }}
            />
          </div>
        </div>

        {!attemptId ? (
          <Loader />
        ) : (
          <div className="mx-auto max-w-[900px] px-4 py-8 pb-28">
            <p className="font-Poppins text-black/50 dark:text-white/50 mb-2">
              Question {current + 1} of {questions.length}
            </p>
            <h2 className="font-Poppins font-semibold text-black dark:text-white text-[18px] leading-relaxed mb-6 whitespace-pre-wrap">
              {question?.questionText}
            </h2>

            <div className="space-y-3 mb-8">
              {(question?.options ?? []).map((opt: string, i: number) => {
                const selected = answers[current] === i;
                return (
                  <button
                    key={i}
                    onClick={() => selectAnswer(i)}
                    className={`w-full text-left font-Poppins text-[14.5px] rounded-xl border p-4 transition ${
                      selected
                        ? "border-[#2190ff] bg-[#2190ff]/10 text-black dark:text-white"
                        : "border-black/10 dark:border-white/15 text-black/80 dark:text-white/80 hover:border-[#2190ff]/50"
                    }`}
                  >
                    <span
                      className={`inline-flex items-center justify-center w-7 h-7 rounded-full mr-3 text-[13px] font-bold ${
                        selected
                          ? "bg-[#2190ff] text-white"
                          : "bg-black/5 dark:bg-white/10 text-black/60 dark:text-white/60"
                      }`}
                    >
                      {LETTERS[i]}
                    </span>
                    {opt}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center justify-between">
              <button
                onClick={() => setCurrent((c) => Math.max(0, c - 1))}
                disabled={current === 0}
                className="font-Poppins px-5 py-2.5 rounded-full border border-black/10 dark:border-white/20 text-black dark:text-white disabled:opacity-40"
              >
                Previous
              </button>
              {current < questions.length - 1 ? (
                <button
                  onClick={() => setCurrent((c) => c + 1)}
                  className="font-Poppins px-5 py-2.5 rounded-full bg-[#2190ff] text-white font-semibold"
                >
                  Next →
                </button>
              ) : (
                <button
                  onClick={() =>
                    void handleSubmit()
                  }
                  disabled={submitting}
                  className="font-Poppins px-6 py-2.5 rounded-full bg-green-600 text-white font-semibold disabled:opacity-50"
                >
                  {submitting ? "Submitting..." : "Submit Quiz"}
                </button>
              )}
            </div>

            {/* floating nav */}
            <div className="fixed bottom-6 right-6 z-40">
              <button
                onClick={() => setShowNavSheet(true)}
                className="w-12 h-12 rounded-full bg-[#2190ff] text-white shadow-lg font-Poppins font-bold"
                aria-label="Question navigator"
              >
                {answeredCount}/{questions.length}
              </button>
            </div>

            {showNavSheet && (
              <div
                className="fixed inset-0 z-50 bg-black/40 flex items-end sm:items-center sm:justify-center"
                onClick={() => setShowNavSheet(false)}
              >
                <div
                  className="w-full sm:max-w-md bg-white dark:bg-slate-900 rounded-t-2xl sm:rounded-2xl p-6"
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="font-Poppins font-semibold text-black dark:text-white">
                      Jump to question
                    </h3>
                    <button
                      onClick={() => setShowNavSheet(false)}
                      className="text-black/50 dark:text-white/50 font-Poppins"
                    >
                      Close
                    </button>
                  </div>
                  <div className="grid grid-cols-6 gap-2">
                    {questions.map((_, i) => {
                      const isCurrent = i === current;
                      const isAnswered = answers[i] !== undefined;
                      return (
                        <button
                          key={i}
                          onClick={() => {
                            setCurrent(i);
                            setShowNavSheet(false);
                          }}
                          className={`h-10 rounded-lg font-Poppins font-semibold text-[13px] ${
                            isCurrent
                              ? "bg-[#2190ff] text-white"
                              : isAnswered
                                ? "bg-green-100 text-green-700 dark:bg-green-500/20 dark:text-green-300"
                                : "bg-black/5 dark:bg-white/10 text-black/50 dark:text-white/50"
                          }`}
                        >
                          {i + 1}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </Protected>
    </div>
  );
};

export default QuizTakePage;
