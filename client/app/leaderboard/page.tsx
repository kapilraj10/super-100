"use client";
import React, { FC, useState } from "react";
import Link from "next/link";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import SafeImage from "../utils/SafeImage";
import {
  useGetLeaderboardCategoriesQuery,
  useGetLeaderboardQuery,
} from "@/redux/features/leaderboard/leaderboardApi";
import { useSelector } from "react-redux";
import { TableSkeleton } from "../components/ui/Skeleton";
import EmptyState from "../components/ui/EmptyState";
import { FiAward, FiTrendingUp, FiTarget } from "react-icons/fi";

type Props = {};

const LeaderboardPage: FC<Props> = () => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const [category, setCategory] = useState("");
  const { user } = useSelector((state: any) => state.auth);
  const { data: catData } = useGetLeaderboardCategoriesQuery(undefined, {});
  const { data, isLoading } = useGetLeaderboardQuery(
    category ? { category } : {},
  );

  const leaderboard: any[] = data?.leaderboard ?? [];
  const myRank = data?.me;
  const medal = (rank: number) =>
    rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `#${rank}`;
  const medalColor = (rank: number) =>
    rank === 1 ? "text-amber-500" : rank === 2 ? "text-surface-400" : rank === 3 ? "text-orange-600" : "text-surface-500";

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Heading
        title="Leaderboard"
        description="See how your quiz scores rank against other Super 100 students."
        keywords="Leaderboard,Ranking"
      />
      <Header open={open} setOpen={setOpen} activeItem={6} setRoute={setRoute} route={route} />

      <main className="container-narrow py-10">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 text-xs font-semibold font-Poppins mb-4">
            <FiAward size={14} />
            Rankings
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold font-Josefin text-navy dark:text-white">
            <span className="text-gradient">Leaderboard</span>
          </h1>
          <p className="mt-3 text-surface-500 dark:text-surface-400 font-Poppins">
            Points are the sum of your best score in each quiz.
          </p>
          <Link
            href="/cee-rankers"
            className="inline-flex items-center gap-1.5 mt-3 text-sm font-Poppins font-medium text-brand-600 hover:underline"
          >
            <FiAward size={14} /> See our CEE rankers
          </Link>
        </div>

        {/* Category filters */}
        <div className="flex flex-wrap gap-2 justify-center mb-8">
          <button
            onClick={() => setCategory("")}
            className={`px-4 py-2 rounded-full font-Poppins text-sm font-medium transition-all ${
              category === ""
                ? "bg-brand-600 text-white shadow-brand"
                : "border border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800"
            }`}
          >
            Overall
          </button>
          {(catData?.categories ?? []).map((cat: string) => (
            <button
              key={cat}
              onClick={() => setCategory(cat)}
              className={`px-4 py-2 rounded-full font-Poppins text-sm font-medium transition-all ${
                category === cat
                  ? "bg-brand-600 text-white shadow-brand"
                  : "border border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400 hover:bg-surface-50 dark:hover:bg-surface-800"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        {isLoading ? (
          <TableSkeleton rows={10} cols={4} />
        ) : (
          <>
            {/* Top 3 podium */}
            {leaderboard.length >= 3 && (
              <div className="flex items-end justify-center gap-4 mb-10 px-4">
                {[leaderboard[1], leaderboard[0], leaderboard[2]].map((entry, i) => {
                  if (!entry) return <div key={i} />;
                  const heights = ["h-20", "h-28", "h-16"];
                  return (
                    <div key={entry.userId ?? i} className="flex flex-col items-center gap-2 flex-1 max-w-[140px]">
                      <SafeImage
                        src={entry.avatar}
                        width={48}
                        height={48}
                        alt=""
                        className="w-12 h-12 rounded-full object-cover ring-2 ring-surface-200 dark:ring-surface-700"
                      />
                      <span className={`text-2xl ${medalColor(entry.rank)}`}>
                        {medal(entry.rank)}
                      </span>
                      <span className="font-Poppins font-semibold text-navy dark:text-white text-sm text-center truncate w-full">
                        {entry.name}
                      </span>
                      <span className="font-Poppins text-xs font-bold text-brand-600 dark:text-brand-400">
                        {entry.points} pts
                      </span>
                      <div
                        className={`w-full ${heights[i]} rounded-t-xl ${
                          i === 1
                            ? "bg-gradient-to-t from-amber-400 to-amber-200 dark:from-amber-600 dark:to-amber-800"
                            : i === 0
                              ? "bg-gradient-to-t from-surface-300 to-surface-200 dark:from-surface-500 dark:to-surface-700"
                              : "bg-gradient-to-t from-orange-300 to-orange-200 dark:from-orange-600 dark:to-orange-800"
                        }`}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {/* Full list */}
            <div className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 overflow-hidden mb-6">
              {leaderboard.length === 0 ? (
                <EmptyState
                  icon={<FiAward size={28} />}
                  title="No rankings yet"
                  description="Complete a quiz to appear on the leaderboard."
                />
              ) : (
                leaderboard.map((entry) => {
                  const isMe = user && entry.userId === user._id;
                  return (
                    <div
                      key={entry.userId ?? entry.rank}
                      className={`flex items-center gap-4 px-5 py-3.5 border-b last:border-b-0 border-surface-100 dark:border-surface-800 transition-colors ${
                        isMe
                          ? "bg-brand-50 dark:bg-brand-950/30"
                          : "hover:bg-surface-50 dark:hover:bg-surface-800/50"
                      }`}
                    >
                      <span className={`font-Poppins font-bold w-12 text-center ${medalColor(entry.rank)}`}>
                        {medal(entry.rank)}
                      </span>
                      <SafeImage
                        src={entry.avatar}
                        width={36}
                        height={36}
                        alt=""
                        className="w-9 h-9 rounded-full object-cover"
                      />
                      <div className="flex-1 min-w-0">
                        <span className="font-Poppins text-sm font-semibold text-navy dark:text-white truncate block">
                          {entry.name}
                          {isMe && (
                            <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded bg-brand-100 dark:bg-brand-900 text-brand-600 dark:text-brand-400 font-bold">
                              You
                            </span>
                          )}
                        </span>
                      </div>
                      <span className="font-Poppins text-xs text-surface-500 dark:text-surface-400 hidden sm:inline">
                        {entry.quizzesAttempted} tests
                      </span>
                      <span className="font-Poppins text-xs text-surface-500 dark:text-surface-400 hidden sm:inline w-12 text-right">
                        {entry.accuracy}%
                      </span>
                      <span className="font-Poppins font-bold text-brand-600 dark:text-brand-400 text-sm w-20 text-right">
                        {entry.points} pts
                      </span>
                    </div>
                  );
                })
              )}
            </div>

            {/* My rank */}
            {myRank && myRank.rank > (leaderboard.length || 0) && (
              <div className="rounded-2xl bg-brand-50 dark:bg-brand-950/30 border border-brand-200 dark:border-brand-900 px-5 py-4 flex items-center justify-between font-Poppins">
                <div className="flex items-center gap-3">
                  <span className="text-sm text-surface-600 dark:text-surface-400">Your rank</span>
                  <span className="font-bold text-brand-600 text-lg">#{myRank.rank}</span>
                </div>
                <span className="font-bold text-brand-600">{myRank.points} pts</span>
              </div>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default LeaderboardPage;