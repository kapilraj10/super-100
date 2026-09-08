"use client";
import React, { FC, useState } from "react";
import Protected from "../../hooks/useProtected";
import Heading from "../../../app/utils/Heading";
import Header from "../../../app/components/Header";
import Footer from "../../../app/components/Footer";
import Loader from "../../../app/components/Loader/Loader";
import { styles } from "../../../app/styles/style";
import { useRouter } from "next/navigation";
import { toast } from "react-hot-toast";
import { useSelector } from "react-redux";
import {
  useGetQuizQuery,
  useStartAttemptMutation,
} from "@/redux/features/quiz/quizzesApi";

type Props = {
  params: { id: string };
};

const QuizDetailsPage: FC<Props> = ({ params }) => {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const { data, isLoading, error } = useGetQuizQuery(params.id);
  const [startAttempt, { isLoading: starting }] = useStartAttemptMutation();

  const quiz = data?.quiz;

  const handleStart = async () => {
    try {
      const result = await startAttempt(params.id).unwrap();
      router.push(`/quizzes/${params.id}/take`);
    } catch (err: any) {
      toast.error(err?.data?.message || "Could not start the quiz.");
    }
  };

  return (
    <div className="min-h-screen">
      <Protected>
        <Heading
          title={`${quiz?.title ?? "Quiz"} - ELearning`}
          description="Quiz details and instructions"
          keywords="Quiz,Practice"
        />
        <Header
          open={open}
          setOpen={setOpen}
          activeItem={5}
          setRoute={setRoute}
          route={route}
        />
        {isLoading ? (
          <Loader />
        ) : error || !quiz ? (
          <div className="text-center py-20 font-Poppins text-black/60 dark:text-white/60">
            Quiz not found.
          </div>
        ) : (
          <div className="mx-auto max-w-[760px] px-4 py-10">
            <div className="bg-white dark:bg-slate-900 rounded-2xl p-8 border border-black/5 dark:border-white/10 shadow-sm">
              <div className="flex items-center gap-3 mb-4">
                <span className="text-[12px] font-Poppins px-3 py-1 rounded-full bg-[#2190ff]/10 text-[#2190ff] font-semibold">
                  {quiz.category}
                </span>
                {quiz.isPremium && (
                  <span className="text-[11px] font-Poppins px-2 py-1 rounded-full bg-amber-400/20 text-amber-600 dark:text-amber-300 font-semibold">
                    PRO
                  </span>
                )}
              </div>
              <h1 className="font-Poppins font-bold text-black dark:text-white text-[26px] mb-2">
                {quiz.title}
              </h1>
              <p className="font-Poppins text-black/60 dark:text-white/60 mb-6">
                {quiz.description || "Test your knowledge with this quiz."}
              </p>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-8">
                {[
                  { label: "Questions", value: quiz.questionCount },
                  { label: "Duration", value: `${quiz.durationMinutes} min` },
                  { label: "Total Marks", value: quiz.totalMarks },
                  {
                    label: "Negative",
                    value: quiz.negativeMarking ? "Yes" : "No",
                  },
                ].map((item) => (
                  <div
                    key={item.label}
                    className="rounded-xl bg-black/[0.03] dark:bg-white/5 p-4 text-center"
                  >
                    <div className="font-Poppins font-bold text-[#2190ff] text-[18px]">
                      {item.value}
                    </div>
                    <div className="text-[12px] font-Poppins text-black/50 dark:text-white/50">
                      {item.label}
                    </div>
                  </div>
                ))}
              </div>

              <h2 className="font-Poppins font-semibold text-black dark:text-white mb-2">
                Instructions
              </h2>
              <ul className="list-disc pl-5 font-Poppins text-[14px] text-black/60 dark:text-white/60 space-y-1 mb-8">
                <li>The timer starts as soon as you begin.</li>
                <li>
                  The quiz auto-submits when the time runs out — your answers up
                  to that point are saved.
                </li>
                <li>You can review explanations after submitting.</li>
              </ul>

              <button
                onClick={() => void handleStart()}
                disabled={starting}
                className={styles.button}
              >
                {starting ? "Starting..." : "Start Quiz"}
              </button>
            </div>
          </div>
        )}
        <Footer />
      </Protected>
    </div>
  );
};

export default QuizDetailsPage;
