"use client";
import React, { FC } from "react";
import { useSelector } from "react-redux";
import Link from "next/link";
import { useGetMyDashboardQuery, useGetMyAnalyticsQuery } from "@/redux/features/dashboard/dashboardApi";
import { DashboardSkeleton } from "../ui/Skeleton";
import EmptyState from "../ui/EmptyState";
import Badge from "../ui/Badge";
import {
  FiTarget,
  FiBookOpen,
  FiTrendingUp,
  FiAward,
  FiClock,
  FiUsers,
  FiZap,
  FiChevronRight,
  FiCheckCircle,
  FiPlay,
} from "react-icons/fi";

const DashboardSection: FC = () => {
  const { user } = useSelector((state: any) => state.auth);
  const { data: dashData, isLoading, error } = useGetMyDashboardQuery(undefined, {
    skip: !user,
    refetchOnMountOrArgChange: true,
  });
  const { data: analyticsData, isLoading: loadingAnalytics } = useGetMyAnalyticsQuery(
    undefined,
    { skip: !user, refetchOnMountOrArgChange: true },
  );

  const dashboard = dashData?.dashboard;
  const analytics = analyticsData?.analytics;

  if (isLoading) {
    return (
      <div className="py-4">
        <DashboardSkeleton />
      </div>
    );
  }

  if (error) {
    return (
      <EmptyState
        icon={<FiTrendingUp size={28} />}
        title="Could not load dashboard"
        description="Something went wrong while fetching your dashboard. Please try again."
      />
    );
  }

  const stats: any = dashboard?.stats ?? {};
  const recentAttempts = dashboard?.recentAttempts ?? [];
  const recommended = dashboard?.recommendedQuizzes ?? [];

  return (
    <div className="w-full">
      {/* Stats grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-8">
        {[
          { label: "Accuracy", value: `${stats.accuracy ?? 0}%`, icon: <FiTarget size={18} />, color: "blue" as const, sub: stats.averagePercentage ? `${stats.averagePercentage}% avg score` : "Take tests to begin" },
          { label: "Questions Solved", value: stats.totalCorrect ?? 0, icon: <FiBookOpen size={18} />, color: "green" as const, sub: `${stats.totalWrong ?? 0} wrong` },
          { label: "Mock Tests", value: stats.quizzesAttempted ?? 0, icon: <FiClock size={18} />, color: "purple" as const, sub: `${stats.availableQuizzes ?? 0} available` },
          { label: "Study Time", value: analytics ? `${analytics.totals.totalHours}h` : "—", icon: <FiTrendingUp size={18} />, color: "orange" as const, sub: analytics ? `${analytics.totals.quizHours}h quiz` : "" },
          { label: "Streak", value: analytics ? `${analytics.streakDays}d` : "—", icon: <FiZap size={18} />, color: "red" as const, sub: analytics ? "Keep it going!" : "" },
          { label: "Rank", value: stats.rank ? `#${stats.rank}` : "—", icon: <FiUsers size={18} />, color: "blue" as const, sub: `of ${stats.totalRankedUsers ?? 0} students` },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-4 shadow-soft dark:shadow-none transition-all duration-300 hover:shadow-soft-lg hover:-translate-y-0.5"
          >
            <div className={`w-9 h-9 rounded-xl flex items-center justify-center mb-3 ${
              stat.color === "blue" ? "bg-brand-50 dark:bg-brand-950/50 text-brand-600 dark:text-brand-400" :
              stat.color === "green" ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400" :
              stat.color === "purple" ? "bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400" :
              stat.color === "orange" ? "bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400" :
              "bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400"
            }`}>
              {stat.icon}
            </div>
            <p className="text-xl font-bold text-surface-900 dark:text-white font-Poppins">
              {stat.value}
            </p>
            <p className="text-xs text-surface-500 dark:text-surface-400 font-Poppins">{stat.label}</p>
            <p className="mt-1 text-[10px] text-surface-400 font-Poppins">{stat.sub}</p>
          </div>
        ))}
      </div>

      {/* Main content grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 mb-8">
        {/* Recent attempts */}
        <div className="lg:col-span-2">
          <div className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-6 shadow-soft dark:shadow-none mb-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-bold text-surface-900 dark:text-white font-Poppins flex items-center gap-2">
                <FiPlay size={16} className="text-brand-600" />
                Recent Attempts
              </h2>
              <Link href="/history" className="text-sm text-brand-600 dark:text-brand-400 font-Poppins font-medium hover:underline">
                View All
              </Link>
            </div>

            {recentAttempts.length === 0 ? (
              <EmptyState
                title="No attempts yet"
                description="Start your first mock test to see your progress here."
                action={
                  <Link
                    href="/quizzes"
                    className="inline-flex items-center gap-2 h-10 px-5 bg-brand-600 text-white text-sm font-semibold font-Poppins rounded-xl hover:bg-brand-700 transition-all"
                  >
                    <FiZap size={14} />
                    Explore Tests
                  </Link>
                }
              />
            ) : (
              <div className="space-y-3">
                {recentAttempts.slice(0, 5).map((attempt: any) => (
                  <Link
                    key={attempt._id}
                    href={`/results/${attempt._id}`}
                    className="flex items-center justify-between p-4 rounded-xl border border-surface-100 dark:border-surface-800 hover:bg-surface-50 dark:hover:bg-surface-800/50 transition-colors group"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                          attempt.percentage >= 60
                            ? "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600"
                            : attempt.percentage >= 40
                              ? "bg-amber-50 dark:bg-amber-950/50 text-amber-600"
                              : "bg-red-50 dark:bg-red-950/50 text-red-600"
                        }`}
                      >
                        <FiCheckCircle size={18} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-surface-900 dark:text-white font-Poppins truncate">
                          {attempt.quizTitle || "Mock Test"}
                        </p>
                        <p className="text-xs text-surface-400 font-Poppins">
                          {attempt.submittedAt
                            ? new Date(attempt.submittedAt).toLocaleDateString()
                            : new Date(attempt.createdAt || Date.now()).toLocaleDateString()}{" "}
                          · Score {attempt.score}/{attempt.totalMarks}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 flex-shrink-0">
                      <span className={`text-sm font-bold font-Poppins ${
                        attempt.percentage >= 60 ? "text-emerald-600" : attempt.percentage >= 40 ? "text-amber-600" : "text-red-500"
                      }`}>
                        {attempt.percentage}%
                      </span>
                      <FiChevronRight size={16} className="text-surface-300 group-hover:text-brand-600 transition-colors" />
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right column */}
        <div className="space-y-6">
          {/* Recommended */}
          <div className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-6 shadow-soft dark:shadow-none">
            <h2 className="text-lg font-bold text-surface-900 dark:text-white font-Poppins flex items-center gap-2 mb-4">
              <FiAward size={16} className="text-purple-600" />
              Recommended for You
            </h2>
            {recommended.length === 0 ? (
              <p className="text-sm text-surface-400 font-Poppins">
                Take a few tests to get personalized recommendations.
              </p>
            ) : (
              <div className="space-y-3">
                {recommended.slice(0, 3).map((quiz: any) => (
                  <Link
                    key={quiz._id}
                    href={`/quizzes/${quiz._id}`}
                    className="block p-3.5 rounded-xl border border-surface-100 dark:border-surface-800 hover:bg-surface-50 dark:hover:bg-surface-800/50 transition-colors"
                  >
                    <p className="text-sm font-semibold text-surface-900 dark:text-white font-Poppins">
                      {quiz.title}
                    </p>
                    <p className="text-xs text-surface-400 font-Poppins mt-1">
                      {quiz.questionCount} questions · {quiz.durationMinutes} min
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>

          {/* Study stats */}
          <div className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-6 shadow-soft dark:shadow-none">
            <h2 className="text-lg font-bold text-surface-900 dark:text-white font-Poppins flex items-center gap-2 mb-4">
              <FiTrendingUp size={16} className="text-emerald-600" />
              Weekly Activity
            </h2>
            {loadingAnalytics || !analytics ? (
              <p className="text-sm text-surface-400 font-Poppins">Loading activity...</p>
            ) : (
              <div className="space-y-4">
                {[
                  { label: "Practice Time", value: `${analytics.totals.quizHours}h`, pct: Math.min(100, (analytics.totals.quizSeconds / 3600) * 10) },
                  { label: "Video Learning", value: `${analytics.totals.videoHours}h`, pct: Math.min(100, (analytics.totals.videoSeconds / 3600) * 10) },
                  { label: "Quizzes Taken", value: analytics.counts.quizzesTaken, pct: Math.min(100, analytics.counts.quizzesTaken * 10) },
                  { label: "Best Score", value: `${analytics.quiz.bestPercentage}%`, pct: analytics.quiz.bestPercentage },
                ].map((item, i) => (
                  <div key={i}>
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="text-xs font-medium text-surface-600 dark:text-surface-400 font-Poppins">
                        {item.label}
                      </span>
                      <span className="text-xs font-bold text-surface-900 dark:text-white font-Poppins">
                        {item.value}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-surface-100 dark:bg-surface-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-600 transition-all duration-700"
                        style={{ width: `${item.pct}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default DashboardSection;