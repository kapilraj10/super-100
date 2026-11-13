"use client";
import React from "react";
import Link from "next/link";
import { FiAward, FiArrowRight } from "react-icons/fi";
import SafeImage from "../../utils/SafeImage";
import { useGetCeeRankersQuery } from "@/redux/features/student/studentApi";

/**
 * Social proof directly below the hero: real CEE toppers published by the
 * admin. Renders nothing until there is at least one published ranker, so the
 * homepage never shows placeholder or invented results.
 */
const RankersStrip = () => {
  const { data } = useGetCeeRankersQuery();
  const latestYear = data?.years?.[0];
  const rankers = (data?.rankers ?? [])
    .filter((r) => r.year === latestYear)
    .sort((a, b) => a.rank - b.rank)
    .slice(0, 4);

  if (!rankers.length) return null;

  return (
    <section aria-labelledby="rankers-title" className="container-main pb-12 lg:pb-16">
      <div className="rounded-3xl border border-surface-200/80 dark:border-surface-700 bg-white/80 dark:bg-surface-800/60 shadow-soft p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
          <div className="flex items-center gap-3">
            <span className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-900/30 text-amber-500 flex items-center justify-center">
              <FiAward size={18} aria-hidden />
            </span>
            <div>
              <h2 id="rankers-title" className="font-Josefin font-bold text-lg text-navy dark:text-white">
                From aspirant to achiever
              </h2>
              <p className="text-xs text-surface-500 dark:text-surface-400 font-Poppins">
                Super 100 students who made it in CEE {latestYear}
              </p>
            </div>
          </div>
          <Link
            href="/cee-rankers"
            className="inline-flex items-center gap-1.5 text-sm font-semibold font-Poppins text-brand-600 dark:text-brand-300 hover:underline focus-ring rounded"
          >
            See all rankers <FiArrowRight size={14} aria-hidden />
          </Link>
        </div>

        <ul className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          {rankers.map((r) => (
            <li
              key={r._id}
              className="flex items-center gap-3 rounded-2xl border border-surface-100 dark:border-surface-700 p-3 min-w-0"
            >
              <SafeImage
                src={r.photo}
                alt={r.name}
                width={44}
                height={44}
                className="w-11 h-11 rounded-full object-cover shrink-0"
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-navy dark:text-white font-Poppins truncate">{r.name}</p>
                <p className="text-xs font-bold text-amber-600 font-Poppins">Rank #{r.rank}</p>
                {r.college && (
                  <p className="text-[11px] text-surface-500 font-Poppins truncate">{r.college}</p>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
};

export default RankersStrip;
