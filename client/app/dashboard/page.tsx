"use client";
import React, { FC, useEffect, useState } from "react";
import Protected from "../hooks/useProtected";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Loader from "../components/Loader/Loader";
import { styles } from "../styles/style";
import Link from "next/link";
import { useSelector } from "react-redux";
import { useGetMyAttemptsQuery } from "@/redux/features/quiz/quizzesApi";

type Props = {};

const DashboardPage: FC<Props> = (props) => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const { user } = useSelector((state: any) => state.auth);
  const { data, isLoading } = useGetMyAttemptsQuery({ limit: 100 });

  const attempts: any[] = data?.attempts ?? [];
  const completed = attempts.filter((a) => a.status === "completed");
  const totalScore = completed.reduce((sum, a) => sum + (a.score || 0), 0);
  const accuracy =
    completed.length > 0
      ? Math.round(
          completed.reduce((s, a) => s + (a.percentage || 0), 0) /
            completed.length,
        )
      : 0;

  return (
    <div className="min-h-screen">
      <Protected>
        <Heading
          title={`Dashboard - ELearning`}
          description="Track your quiz performance and progress"
          keywords="Quiz,LMS,Dashboard"
        />
        <Header
          open={open}
          setOpen={setOpen}
          activeItem={99}
          setRoute={setRoute}
          route={route}
        />
        {isLoading ? (
          <Loader />
        ) : (
          <div className="mx-auto max-w-[1200px] px-4 py-8">
            <h1 className={`${styles.title} !text-[28px]`}>
              Welcome back, {user?.name?.split(" ")[0]}!
            </h1>
            <p className="text-center text-black/60 dark:text-white/60 font-Poppins pb-6">
              Your exam preparation at a glance.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
              {[
                { label: "Quizzes Taken", value: completed.length },
                { label: "Total Score", value: totalScore },
                { label: "Avg. Accuracy", value: `${accuracy}%` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="bg-white dark:bg-slate-900 rounded-xl p-5 text-center shadow-sm border border-black/5 dark:border-white/10"
                >
                  <div className="text-[30px] font-Poppins font-bold text-[#2190ff]">
                    {stat.value}
                  </div>
                  <div className="text-black/60 dark:text-white/60 font-Poppins text-[14px]">
                    {stat.label}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-3 mb-10">
              <Link href="/quizzes" className={styles.button}>
                Take a Quiz
              </Link>
              <Link
                href="/leaderboard"
                className="flex items-center justify-center px-6 rounded-full border border-[#2190ff] text-[#2190ff] min-h-[45px] font-Poppins font-semibold hover:bg-[#2190ff]/10 transition"
              >
                Leaderboard
              </Link>
              <Link
                href="/plans"
                className="flex items-center justify-center px-6 rounded-full border border-[#2190ff] text-[#2190ff] min-h-[45px] font-Poppins font-semibold hover:bg-[#2190ff]/10 transition"
              >
                Upgrade Plan
              </Link>
            </div>

            <h2 className={`${styles.title} !text-left`}>Recent Attempts</h2>
            {completed.length === 0 ? (
              <p className="font-Poppins text-black/60 dark:text-white/60">
                No attempts yet — start your first quiz to see stats here.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left font-Poppins">
                  <thead>
                    <tr className="border-b border-black/10 dark:border-white/10 text-black/70 dark:text-white/70">
                      <th className="py-3 pr-4">Quiz</th>
                      <th className="py-3 pr-4">Score</th>
                      <th className="py-3 pr-4">Accuracy</th>
                      <th className="py-3">Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {completed.slice(0, 8).map((attempt) => (
                      <tr
                        key={attempt._id}
                        className="border-b border-black/5 dark:border-white/5 cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/5"
                        onClick={() =>
                          (window.location.href = `/results/${attempt._id}`)
                        }
                      >
                        <td className="py-3 pr-4">{attempt.quiz?.title}</td>
                        <td className="py-3 pr-4">
                          {attempt.score}/{attempt.totalMarks}
                        </td>
                        <td className="py-3 pr-4">{attempt.percentage}%</td>
                        <td className="py-3">
                          {new Date(
                            attempt.completedAt || attempt.createdAt,
                          ).toLocaleDateString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
        <Footer />
      </Protected>
    </div>
  );
};

export default DashboardPage;
