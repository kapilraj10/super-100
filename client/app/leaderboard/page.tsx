"use client";
import React, { FC, useEffect, useState } from "react";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Loader from "../components/Loader/Loader";
import { styles } from "../styles/style";
import {
  useGetLeaderboardCategoriesQuery,
  useGetLeaderboardQuery,
} from "@/redux/features/leaderboard/leaderboardApi";
import { useSelector } from "react-redux";

type Props = {};

const LeaderboardPage: FC<Props> = (props) => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const [category, setCategory] = useState("");
  const { user } = useSelector((state: any) => state.auth);
  const { data: catData } = useGetLeaderboardCategoriesQuery(undefined, {});
  const { data, isLoading } = useGetLeaderboardQuery(
    category ? { category } : {},
  );

  useEffect(() => {
    if (category && !(catData?.categories ?? []).includes(category)) {
      setCategory("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catData]);

  const leaderboard: any[] = data?.leaderboard ?? [];
  const myRank = data?.myRank;
  const medal = (rank: number) =>
    rank === 1 ? "🥇" : rank === 2 ? "🥈" : rank === 3 ? "🥉" : `#${rank}`;

  return (
    <div className="min-h-screen">
      <>
        <Heading
          title={`Leaderboard - ELearning`}
          description="See how you rank against other students"
          keywords="Leaderboard,Ranking"
        />
        <Header
          open={open}
          setOpen={setOpen}
          activeItem={6}
          setRoute={setRoute}
          route={route}
        />
        <div className="mx-auto max-w-[760px] px-4 py-8">
          <h1 className={`${styles.title} !text-[28px]`}>🏆 Leaderboard</h1>
          <p className="text-center text-black/60 dark:text-white/60 font-Poppins pb-4">
            Points are the sum of your best score in each quiz.
          </p>

          <div className="flex flex-wrap gap-2 justify-center pb-6">
            <button
              onClick={() => setCategory("")}
              className={`px-4 py-1.5 rounded-full font-Poppins text-[13.5px] border transition ${
                category === ""
                  ? "bg-[#2190ff] text-white border-[#2190ff]"
                  : "border-black/10 dark:border-white/20 text-black dark:text-white"
              }`}
            >
              Overall
            </button>
            {(catData?.categories ?? []).map((cat: string) => (
              <button
                key={cat}
                onClick={() => setCategory(cat)}
                className={`px-4 py-1.5 rounded-full font-Poppins text-[13.5px] border transition ${
                  category === cat
                    ? "bg-[#2190ff] text-white border-[#2190ff]"
                    : "border-black/10 dark:border-white/20 text-black dark:text-white"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {isLoading ? (
            <Loader />
          ) : (
            <>
              {/* top three podium */}
              <div className="grid grid-cols-3 gap-3 items-end mb-6">
                {[leaderboard[1], leaderboard[0], leaderboard[2]].map(
                  (entry, i) => {
                    if (!entry) return <div key={i} />;
                    const rank = entry.rank;
                    const heights = ["h-20", "h-24", "h-16"];
                    return (
                      <div
                        key={entry.user?._id ?? i}
                        className="flex flex-col items-center gap-2"
                      >
                        <span className="text-[26px]">{medal(rank)}</span>
                        <span className="font-Poppins font-semibold text-black dark:text-white text-[13px] text-center truncate w-full">
                          {entry.user?.name}
                        </span>
                        <span className="font-Poppins text-[12px] text-[#2190ff] font-bold">
                          {entry.points} pts
                        </span>
                        <div
                          className={`w-full ${heights[i]} rounded-t-xl bg-gradient-to-t from-[#2190ff]/70 to-[#2190ff]/30`}
                        />
                      </div>
                    );
                  },
                )}
              </div>

              {/* full table */}
              <div className="bg-white dark:bg-slate-900 rounded-xl border border-black/5 dark:border-white/10 overflow-hidden mb-4">
                {leaderboard.length === 0 ? (
                  <p className="text-center font-Poppins text-black/50 dark:text-white/50 py-8">
                    No rankings yet — take a quiz to appear here!
                  </p>
                ) : (
                  leaderboard.map((entry) => (
                    <div
                      key={entry.user?._id ?? entry.rank}
                      className={`flex items-center gap-4 px-5 py-3 border-b last:border-b-0 border-black/5 dark:border-white/5 ${
                        user && entry.user?._id === user._id
                          ? "bg-[#2190ff]/10"
                          : ""
                      }`}
                    >
                      <span className="font-Poppins font-bold w-10 text-black dark:text-white">
                        {medal(entry.rank)}
                      </span>
                      <span className="flex-1 font-Poppins text-black dark:text-white truncate">
                        {entry.user?.name}
                        {entry.examType ? (
                          <span className="ml-2 text-[11px] text-black/40 dark:text-white/40">
                            {entry.examType}
                          </span>
                        ) : null}
                      </span>
                      <span className="font-Poppins text-[13px] text-black/50 dark:text-white/50 hidden sm:inline">
                        {entry.accuracy}% acc
                      </span>
                      <span className="font-Poppins font-bold text-[#2190ff]">
                        {entry.points} pts
                      </span>
                    </div>
                  ))
                )}
              </div>

              {myRank && myRank.rank > (data?.leaderboard?.length ?? 0) && (
                <div className="rounded-xl bg-[#2190ff]/10 px-5 py-4 flex items-center justify-between font-Poppins">
                  <span className="text-black dark:text-white">
                    Your rank:{" "}
                    <strong className="text-[#2190ff]">#{myRank.rank}</strong>
                  </span>
                  <span className="font-bold text-[#2190ff]">
                    {myRank.points} pts
                  </span>
                </div>
              )}
            </>
          )}
        </div>
        <Footer />
      </>
    </div>
  );
};

export default LeaderboardPage;
