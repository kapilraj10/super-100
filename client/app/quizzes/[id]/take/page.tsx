"use client";
import React, { FC, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Protected from "../../../hooks/useProtected";
import useAuthState from "../../../hooks/useAuthState";
import Heading from "../../../../app/utils/Heading";
import Loader from "../../../../app/components/Loader/Loader";
import { useParams, useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import {
  useStartAttemptMutation,
  useSubmitAttemptMutation,
} from "@/redux/features/quiz/quizzesApi";
import { FiFlag, FiChevronLeft, FiChevronRight, FiSend, FiGrid, FiX } from "react-icons/fi";
import Image from "next/image";
import { quizError, readQuizDraft, saveQuizDraft } from "@/app/components/Quiz/quizDraft";

const LETTERS = ["A", "B", "C", "D", "E", "F"];

const QuizTakePage: FC = () => {
  const router = useRouter();
  const params: any = useParams();
  const quizId = params?.id as string;

  const { user } = useAuthState();
  const userId = user?._id;
  const draftKey = userId && quizId ? `quiz-draft:${userId}:${quizId}` : "";
  const [startAttempt] = useStartAttemptMutation();
  const [submitAttempt, { isLoading: submitting }] = useSubmitAttemptMutation();

  const [session, setSession] = useState<{ key: string; attemptId: string; deadline: number; quiz: any } | null>(null);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const selections = useRef<Record<number, number>>({});
  const [current, setCurrent] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [showNavSheet, setShowNavSheet] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const [startError, setStartError] = useState("");
  const [startRetry, setStartRetry] = useState(0);
  const submittedRef = useRef(false);
  const autoSubmittedRef = useRef(false);
  const pendingStart = useRef<{ key: string; promise: Promise<any> }>();

  const activeSession = session?.key === draftKey ? session : null;
  const quiz = activeSession?.quiz;
  const attemptId = activeSession?.attemptId;
  const questions: any[] = quiz?.questions ?? [];

  useEffect(() => {
    if (!draftKey) return;
    const key = `${draftKey}:${startRetry}`;
    let cancelled = false;
    const draft = readQuizDraft(draftKey);
    if (pendingStart.current?.key !== key) {
      pendingStart.current = {
        key,
        promise: startAttempt({ quizId, resumeAttemptId: draft?.attemptId }).unwrap(),
      };
    }
    void pendingStart.current.promise.then((result) => {
      if (cancelled) return;
      if (result.completedAttemptId) {
        saveQuizDraft(draftKey, null);
        router.replace(`/results/${result.completedAttemptId}`);
        return;
      }

      const id = result.attempt._id;
      const restored = draft && draft.attemptId === id ? draft.answers : {};
      if (draft && draft.attemptId !== id) toast("Your previous attempt ended. A new attempt has started.");
      const remaining = result.attempt.timeRemaining ?? result.quiz.durationMinutes * 60;
      selections.current = restored;
      saveQuizDraft(draftKey, { attemptId: id, answers: restored });
      setAnswers(restored);
      setCurrent(0);
      setSecondsLeft(remaining);
      submittedRef.current = false;
      autoSubmittedRef.current = false;
      setSession({ key: draftKey, attemptId: id, deadline: Date.now() + remaining * 1000, quiz: result.quiz });
    }, (err) => {
      if (!cancelled) setStartError(quizError(err, "Couldn’t start the quiz. Check your connection and retry."));
    });
    return () => {
      cancelled = true;
    };
  }, [draftKey, quizId, router, startAttempt, startRetry]);

  const handleSubmit = useCallback(async () => {
    if (!attemptId || submittedRef.current) return;
    submittedRef.current = true;
    const answerList = Object.entries(selections.current).map(([questionIndex, selectedIndex]) => ({
      questionIndex: Number(questionIndex),
      selectedIndex,
    }));
    try {
      const result = await submitAttempt({ attemptId, answers: answerList }).unwrap();
      saveQuizDraft(draftKey, null);
      toast.success("Quiz submitted.");
      router.replace(`/results/${result.result._id}`);
    } catch (err) {
      submittedRef.current = false;
      toast.error(quizError(err, "Couldn’t confirm submission. Check your connection and retry."));
    }
  }, [attemptId, draftKey, router, submitAttempt]);

  useEffect(() => {
    if (!activeSession) return;
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((activeSession.deadline - Date.now()) / 1000)));
    const timer = window.setInterval(tick, 1000);
    document.addEventListener("visibilitychange", tick);
    tick();
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [activeSession]);

  useEffect(() => {
    if (!attemptId || secondsLeft !== 0 || autoSubmittedRef.current) return;
    autoSubmittedRef.current = true;
    void handleSubmit();
  }, [attemptId, secondsLeft, handleSubmit]);

  const formatTime = (total: number) => {
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const answeredCount = useMemo(() => Object.keys(answers).length, [answers]);
  const question = questions[current];

  const selectAnswer = (index: number) => {
    if (!question || !activeSession || Date.now() >= activeSession.deadline || submittedRef.current) return;
    const next = { ...selections.current, [current]: index };
    selections.current = next;
    setAnswers(next);
    saveQuizDraft(draftKey, { attemptId: activeSession.attemptId, answers: next });
  };

  const getQuestionStatus = (i: number) => {
    if (i === current) return "current";
    if (answers[i] !== undefined) return "answered";
    return "unanswered";
  };

  if (startError && !quiz) {
    return (
      <div className="min-h-screen bg-white dark:bg-surface-900">
        <Protected>
          <Heading title="Quiz not found" description="Quiz unavailable." keywords="Quiz" />
          <div className="min-h-[70vh] flex flex-col items-center justify-center gap-4 px-6 text-center">
            <h1 className="text-xl font-bold font-Josefin text-navy dark:text-white">Couldn’t start quiz</h1>
            <p className="max-w-md text-sm font-Poppins text-surface-500 dark:text-surface-400">
              {startError}
            </p>
            <button
              onClick={() => { setStartError(""); setStartRetry((retry) => retry + 1); }}
              className="bg-brand-600 hover:bg-brand-700 text-white px-5 py-2.5 rounded-xl text-sm font-semibold font-Poppins"
            >
              Retry
            </button>
          </div>
        </Protected>
      </div>
    );
  }

  if (!quiz) {
    return (
      <div className="min-h-screen bg-white dark:bg-surface-900">
        <Protected>
          <Heading title="Quiz" description="Quiz in progress." keywords="Quiz" />
          <Loader />
        </Protected>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Protected>
        <Heading title={quiz.title} description="Quiz in progress." keywords="Quiz" />

        {/* Top Bar */}
        <div className="sticky top-0 z-40 bg-white/90 dark:bg-surface-900/90 backdrop-blur border-b border-surface-100 dark:border-surface-800">
          <div className="container-main py-3 flex items-center justify-between gap-3">
            <button
              onClick={() => {
                if (window.confirm("Exit the quiz? The timer will continue running.")) {
                  router.push(`/quizzes/${quizId}`);
                }
              }}
              className="flex items-center gap-1.5 font-Poppins text-sm text-surface-500 dark:text-surface-400 hover:text-surface-900 dark:hover:text-white transition-colors"
            >
              <FiChevronLeft size={16} />
              Exit
            </button>
            <div className="flex items-center gap-3 min-w-0">
              {/* plain image, not a link — avoids leaving an in-progress quiz */}
              <Image
                src="/logo-full.png"
                alt="Super 100"
                width={57}
                height={35}
                className="hidden sm:block h-[35px] w-auto object-contain dark:bg-white dark:rounded-md dark:px-1"
              />
              <span className="hidden md:block w-px h-5 bg-surface-200 dark:bg-surface-700" />
              <h1 className="font-Poppins font-semibold text-navy dark:text-white text-sm truncate max-w-[200px] sm:max-w-xs">
                {quiz.title}
              </h1>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`font-Poppins font-bold text-base px-3 py-1.5 rounded-lg border ${
                  secondsLeft !== null && secondsLeft < 60
                    ? "bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border-red-200 dark:border-red-900 animate-pulse"
                    : "bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400 border-brand-100 dark:border-brand-900"
                }`}
              >
                {secondsLeft === null ? "--:--" : formatTime(secondsLeft)}
              </span>
              <button
                onClick={() => setShowSubmitConfirm(true)}
                className="hidden sm:inline-flex items-center gap-2 h-9 px-4 bg-emerald-600 text-white text-sm font-semibold font-Poppins rounded-lg hover:bg-emerald-700 transition-all active:scale-[0.98]"
              >
                <FiSend size={14} />
                Submit Quiz
              </button>
            </div>
          </div>
          {/* Progress bar */}
          <div className="h-0.5 bg-surface-100 dark:bg-surface-800">
            <div
              className="h-0.5 bg-brand-600 transition-all duration-300"
              style={{
                width: `${questions.length ? ((answeredCount) / questions.length) * 100 : 0}%`,
              }}
            />
          </div>
        </div>

        {!attemptId ? (
          <Loader />
        ) : (
          <div className="max-w-[900px] mx-auto px-4 py-8 pb-32">
            {/* Progress indicator */}
            <div className="flex items-center justify-between mb-6">
              <p className="font-Poppins text-sm text-surface-500 dark:text-surface-400">
                Question <span className="font-bold text-navy dark:text-white">{current + 1}</span> of {questions.length}
              </p>
              <p className="font-Poppins text-sm text-surface-500 dark:text-surface-400">
                Answered: <span className="font-bold text-emerald-600">{answeredCount}</span>
              </p>
            </div>

            {/* Question */}
            <div className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-6 sm:p-8 shadow-soft dark:shadow-none">
              <h2 className="font-Poppins font-semibold text-navy dark:text-white text-lg sm:text-xl leading-relaxed mb-8 whitespace-pre-wrap">
                {question?.questionText}
              </h2>
              {question?.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={question.image}
                  alt=""
                  className="max-h-[320px] max-w-full rounded-xl border border-surface-100 dark:border-surface-800 bg-white -mt-4 mb-8"
                />
              )}

              <div className="space-y-3">
                {(question?.options ?? []).map((opt: string, i: number) => {
                  const selected = answers[current] === i;
                  return (
                    <button
                      key={i}
                      onClick={() => selectAnswer(i)}
                      className={`w-full text-left font-Poppins text-sm sm:text-[15px] rounded-xl border-2 p-4 transition-all duration-150 ${
                        selected
                          ? "border-brand-600 bg-brand-50 dark:bg-brand-950/30 text-navy dark:text-white"
                          : "border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-300 hover:border-brand-400/50 hover:bg-surface-50 dark:hover:bg-surface-800/50"
                      }`}
                    >
                      <span
                        className={`inline-flex items-center justify-center w-7 h-7 rounded-full mr-3 text-sm font-bold ${
                          selected
                            ? "bg-brand-600 text-white"
                            : "bg-surface-100 dark:bg-surface-800 text-surface-500 dark:text-surface-400"
                        }`}
                      >
                        {LETTERS[i]}
                      </span>
                      {opt}
                      {question?.optionImages?.[i] && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={question.optionImages[i]}
                          alt={`Option ${LETTERS[i]}`}
                          className="block mt-2 ml-10 max-h-[160px] max-w-[calc(100%-2.5rem)] rounded-lg bg-white"
                        />
                      )}
                    </button>
                  );
                })}
              </div>

              {/* Action row */}
              <div className="flex items-center justify-between mt-8 pt-6 border-t border-surface-100 dark:border-surface-800">
                <button
                  onClick={() => setCurrent((c) => Math.max(0, c - 1))}
                  disabled={current === 0}
                  className="inline-flex items-center gap-1.5 font-Poppins px-5 h-10 rounded-xl border border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-300 text-sm font-medium disabled:opacity-40 disabled:cursor-not-allowed hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors"
                >
                  <FiChevronLeft size={16} />
                  Previous
                </button>
                {current < questions.length - 1 ? (
                  <button
                    onClick={() => setCurrent((c) => Math.min(questions.length - 1, c + 1))}
                    className="inline-flex items-center gap-1.5 font-Poppins px-5 h-10 rounded-xl bg-brand-600 text-white text-sm font-semibold hover:bg-brand-700 transition-all active:scale-[0.98]"
                  >
                    Next
                    <FiChevronRight size={16} />
                  </button>
                ) : (
                  <button
                    onClick={() => setShowSubmitConfirm(true)}
                    disabled={submitting}
                    className="inline-flex items-center gap-1.5 font-Poppins px-6 h-10 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700 transition-all active:scale-[0.98] disabled:opacity-50"
                  >
                    <FiSend size={14} />
                    {submitting ? "Submitting…" : "Submit Quiz"}
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Floating palette button */}
        <div className="fixed bottom-6 right-6 z-40 flex items-center gap-3">
          <span className="hidden sm:block font-Poppins text-xs text-surface-400">
            {answeredCount}/{questions.length} answered
          </span>
          <button
            onClick={() => setShowNavSheet(true)}
            className="w-14 h-14 rounded-2xl bg-brand-600 text-white shadow-brand-lg font-Poppins font-bold flex flex-col items-center justify-center hover:bg-brand-700 transition-all active:scale-[0.95]"
            aria-label="Question navigator"
          >
            <FiGrid size={18} />
            <span className="text-[10px] font-medium">{answeredCount}/{questions.length}</span>
          </button>
        </div>

        {/* Question palette sheet */}
        {showNavSheet && (
          <div
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-end sm:items-center sm:justify-center"
            onClick={() => setShowNavSheet(false)}
          >
            <div
              className="w-full sm:max-w-lg bg-white dark:bg-surface-900 rounded-t-2xl sm:rounded-2xl p-6 shadow-xl animate-slide-up sm:animate-scale-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between mb-5">
                <h3 className="font-Poppins font-semibold text-navy dark:text-white text-lg">
                  Questions
                </h3>
                <button
                  onClick={() => setShowNavSheet(false)}
                  className="text-surface-400 hover:text-surface-600 dark:hover:text-surface-300 font-Poppins p-1"
                  aria-label="Close"
                >
                  <FiX size={20} />
                </button>
              </div>
              <div className="grid grid-cols-6 gap-2 max-h-[50vh] overflow-y-auto p-1">
                {questions.map((_, i) => {
                  const status = getQuestionStatus(i);
                  return (
                    <button
                      key={i}
                      onClick={() => {
                        setCurrent(i);
                        setShowNavSheet(false);
                      }}
                      className={`h-10 rounded-lg font-Poppins font-semibold text-sm transition-all ${
                        status === "current"
                          ? "bg-brand-600 text-white ring-2 ring-brand-600 ring-offset-2 dark:ring-offset-surface-900"
                          : status === "answered"
                            ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300"
                            : "bg-surface-100 dark:bg-surface-800 text-surface-500 dark:text-surface-400 hover:bg-surface-200 dark:hover:bg-surface-700"
                      }`}
                    >
                      {i + 1}
                    </button>
                  );
                })}
              </div>
              {/* Legend */}
              <div className="flex items-center gap-4 mt-5 pt-4 border-t border-surface-100 dark:border-surface-800">
                <span className="flex items-center gap-1.5 text-xs font-Poppins text-surface-500">
                  <span className="w-3 h-3 rounded bg-emerald-100 dark:bg-emerald-500/20 border border-emerald-300 dark:border-emerald-700" />
                  Answered
                </span>
                <span className="flex items-center gap-1.5 text-xs font-Poppins text-surface-500">
                  <span className="w-3 h-3 rounded bg-surface-200 dark:bg-surface-700" />
                  Not answered
                </span>
                <span className="flex items-center gap-1.5 text-xs font-Poppins text-surface-500">
                  <span className="w-3 h-3 rounded bg-brand-600" />
                  Current
                </span>
              </div>
              <button
                onClick={() => {
                  setShowNavSheet(false);
                  setShowSubmitConfirm(true);
                }}
                className="w-full mt-4 h-11 rounded-xl bg-emerald-600 text-white text-sm font-semibold font-Poppins hover:bg-emerald-700 transition-all"
              >
                Submit Quiz ({answeredCount}/{questions.length} answered)
              </button>
            </div>
          </div>
        )}

        {/* Submit confirmation */}
        {showSubmitConfirm && (
          <div
            className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setShowSubmitConfirm(false)}
          >
            <div
              className="w-full max-w-sm bg-white dark:bg-surface-900 rounded-2xl p-6 shadow-xl animate-scale-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600 mx-auto mb-4">
                <FiSend size={22} />
              </div>
              <h3 className="text-center text-lg font-semibold text-navy dark:text-white font-Poppins mb-2">
                Submit quiz?
              </h3>
              <p className="text-center text-sm text-surface-500 dark:text-surface-400 font-Poppins mb-6">
                You have answered {answeredCount} of {questions.length} questions.
                {answeredCount < questions.length && " Unanswered questions will be marked as skipped."}
              </p>
              <div className="flex gap-3">
                <button
                  onClick={() => setShowSubmitConfirm(false)}
                  className="flex-1 h-11 rounded-xl border border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-300 text-sm font-medium font-Poppins hover:bg-surface-50 dark:hover:bg-surface-800 transition-colors"
                >
                  Keep Answering
                </button>
                <button
                  onClick={() => void handleSubmit()}
                  disabled={submitting}
                  className="flex-1 h-11 rounded-xl bg-emerald-600 text-white text-sm font-semibold font-Poppins hover:bg-emerald-700 transition-all disabled:opacity-50"
                >
                  {submitting ? "Submitting…" : "Yes, Submit"}
                </button>
              </div>
            </div>
          </div>
        )}
      </Protected>
    </div>
  );
};

export default QuizTakePage;