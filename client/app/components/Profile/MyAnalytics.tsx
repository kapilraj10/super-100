"use client";
import React, { FC } from "react";
import { styles } from "@/app/styles/style";
import { useGetMyAnalyticsQuery } from "@/redux/features/analytics/analyticsApi";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  Legend,
} from "recharts";
import Loader from "../Loader/Loader";

type Props = {
  user: any;
};

const weekLabel = (dateKey: string): string => {
  const d = new Date(`${dateKey}T00:00:00Z`);
  return d.toLocaleDateString(undefined, { weekday: "short" });
};

const MyAnalytics: FC<Props> = ({ user }) => {
  const { data, isLoading } = useGetMyAnalyticsQuery({});

  const analytics: any = data?.analytics;

  const dailyData: any[] = (analytics?.daily ?? []).map((d: any) => ({
    name: weekLabel(d.date),
    Video: Math.round((d.videoSeconds ?? 0) / 60),
    MCQ: Math.round((d.quizSeconds ?? 0) / 60),
  }));

  const totals = analytics?.totals;

  return (
    <div className="w-full">
      <h1 className={`${styles.title} !text-start`}>My Study Analytics</h1>
      <p className={`${styles.label} !text-start`}>
        Kati ghanta padyo — video + MCQ breakdown
      </p>

      {isLoading || !analytics ? (
        <Loader />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-[15px] mt-[20px]">
            <div className="bg-white dark:bg-slate-800 rounded-[5px] shadow-sm p-5 text-center">
              <h2 className="text-[26px] font-Poppins font-semibold dark:text-white text-black">
                {Number(totals.totalHours ?? 0).toFixed(1)}h
              </h2>
              <p className="font-Poppins text-[13px] dark:text-white text-black mt-1">
                Total study time
              </p>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-[5px] shadow-sm p-5 text-center">
              <h2 className="text-[26px] font-Poppins font-semibold text-[#4d62d9]">
                {Number(totals.videoHours ?? 0).toFixed(1)}h
              </h2>
              <p className="font-Poppins text-[13px] dark:text-white text-black mt-1">
                Video lessons
              </p>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-[5px] shadow-sm p-5 text-center">
              <h2 className="text-[26px] font-Poppins font-semibold text-[#F59E0B]">
                {Number(totals.quizHours ?? 0).toFixed(1)}h
              </h2>
              <p className="font-Poppins text-[13px] dark:text-white text-black mt-1">
                MCQ practice
              </p>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-[5px] shadow-sm p-5 text-center">
              <h2 className="text-[26px] font-Poppins font-semibold text-[#22c55e]">
                🔥 {analytics.streakDays ?? 0}
              </h2>
              <p className="font-Poppins text-[13px] dark:text-white text-black mt-1">
                Day streak
              </p>
            </div>
          </div>

          <div className="bg-white dark:bg-slate-800 rounded-[5px] shadow-sm p-5 mt-[20px]">
            <h2 className={`${styles.title} !text-start !text-[18px]`}>
              Last 7 days (minutes)
            </h2>
            <div className="h-[260px] flex items-center justify-center mt-[10px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData} barGap={2} barCategoryGap="25%">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Video" fill="#4d62d9" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="MCQ" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-3 gap-[15px] mt-[20px]">
            <div className="bg-white dark:bg-slate-800 rounded-[5px] shadow-sm p-5 text-center">
              <h2 className="text-[24px] font-Poppins font-semibold dark:text-white text-black">
                {analytics.counts?.lecturesCompleted ?? 0}
              </h2>
              <p className="font-Poppins text-[13px] dark:text-white text-black mt-1">
                Lectures completed
              </p>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-[5px] shadow-sm p-5 text-center">
              <h2 className="text-[24px] font-Poppins font-semibold dark:text-white text-black">
                {analytics.counts?.quizzesTaken ?? 0}
              </h2>
              <p className="font-Poppins text-[13px] dark:text-white text-black mt-1">
                Quizzes taken
              </p>
            </div>
            <div className="bg-white dark:bg-slate-800 rounded-[5px] shadow-sm p-5 text-center">
              <h2 className="text-[24px] font-Poppins font-semibold dark:text-white text-black">
                {Math.round(analytics.quiz?.averagePercentage ?? 0)}%
              </h2>
              <p className="font-Poppins text-[13px] dark:text-white text-black mt-1">
                Average score
              </p>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

export default MyAnalytics;