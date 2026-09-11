"use client";
import React, { FC } from "react";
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
import StatCard from "../ui/StatCard";
import {
  FiClock,
  FiPlay,
  FiEdit3,
  FiAward,
  FiCheckCircle,
  FiHelpCircle,
  FiTarget,
} from "react-icons/fi";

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
      <h1 className="text-2xl font-bold font-Poppins text-surface-900 dark:text-white mb-1">
        My Study Analytics
      </h1>
      <p className="font-Poppins text-sm text-surface-400 mb-8">
        Track your video lessons and MCQ practice — week by week.
      </p>

      {isLoading || !analytics ? (
        <Loader />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
            <StatCard
              icon={<FiClock size={18} />}
              value={`${Number(totals.totalHours ?? 0).toFixed(1)}h`}
              label="Total study time"
              color="blue"
            />
            <StatCard
              icon={<FiPlay size={18} />}
              value={`${Number(totals.videoHours ?? 0).toFixed(1)}h`}
              label="Video lessons"
              color="purple"
            />
            <StatCard
              icon={<FiEdit3 size={18} />}
              value={`${Number(totals.quizHours ?? 0).toFixed(1)}h`}
              label="MCQ practice"
              color="orange"
            />
            <StatCard
              icon={<FiAward size={18} />}
              value={`${analytics.streakDays ?? 0} days`}
              label="Day streak"
              color="red"
            />
          </div>

          <div className="rounded-3xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-5 sm:p-6 mb-6">
            <h2 className="font-Poppins font-semibold text-surface-900 dark:text-white mb-4">
              Last 7 days (minutes)
            </h2>
            <div className="h-[260px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyData} barGap={2} barCategoryGap="25%">
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="currentColor"
                    className="text-surface-100 dark:text-surface-800"
                  />
                  <XAxis
                    dataKey="name"
                    stroke="currentColor"
                    className="text-surface-400 font-Poppins text-xs"
                  />
                  <YAxis
                    stroke="currentColor"
                    className="text-surface-400 font-Poppins text-xs"
                  />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontFamily: "Poppins" }} />
                  <Bar dataKey="Video" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="MCQ" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <StatCard
              icon={<FiCheckCircle size={18} />}
              value={`${analytics.counts?.lecturesCompleted ?? 0}`}
              label="Lectures completed"
              color="blue"
            />
            <StatCard
              icon={<FiHelpCircle size={18} />}
              value={`${analytics.counts?.quizzesTaken ?? 0}`}
              label="Quizzes taken"
              color="green"
            />
            <StatCard
              icon={<FiTarget size={18} />}
              value={`${Math.round(analytics.quiz?.averagePercentage ?? 0)}%`}
              label="Average score"
              color="purple"
            />
          </div>
        </>
      )}
    </div>
  );
};

export default MyAnalytics;