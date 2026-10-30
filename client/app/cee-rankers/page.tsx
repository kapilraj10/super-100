"use client";
import React, { useMemo, useState } from "react";
import Link from "next/link";
import { FiAward, FiMapPin } from "react-icons/fi";
import Heading from "../utils/Heading";
import Header from "../components/Header";
import Footer from "../components/Footer";
import SafeImage from "../utils/SafeImage";
import EmptyState from "../components/ui/EmptyState";
import { useGetCeeRankersQuery } from "@/redux/features/student/studentApi";

// CEE toppers published by the admin (same list the app shows)
const CeeRankersPage = () => {
  const [open, setOpen] = useState(false);
  const [route, setRoute] = useState("Login");
  const { data, isLoading } = useGetCeeRankersQuery();
  const years = data?.years ?? [];
  const [year, setYear] = useState<number | null>(null);
  const selectedYear = year ?? years[0] ?? null;

  const rankers = useMemo(
    () => (data?.rankers ?? []).filter((r) => r.year === selectedYear),
    [data, selectedYear],
  );

  return (
    <div className="min-h-screen bg-white dark:bg-surface-900">
      <Heading
        title="CEE Rankers"
        description="Super 100 students who ranked in the CEE medical entrance exam."
        keywords="CEE toppers,CEE rank,Super 100 results"
      />
      <Header open={open} setOpen={setOpen} activeItem={6} setRoute={setRoute} route={route} />

      <main className="container-main py-10">
        <div className="text-center mb-8">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 text-xs font-semibold font-Poppins mb-4">
            <FiAward size={14} />
            Our toppers
          </div>
          <h1 className="text-3xl sm:text-4xl font-bold font-Josefin text-navy dark:text-white">
            <span className="text-gradient">CEE Rankers</span>
          </h1>
          <p className="mt-3 text-surface-500 dark:text-surface-400 font-Poppins">
            Super 100 students who made it in the CEE. See also the{" "}
            <Link href="/leaderboard" className="text-brand-600 hover:underline">
              quiz leaderboard
            </Link>
            .
          </p>
        </div>

        {years.length > 1 && (
          <div className="flex flex-wrap gap-2 justify-center mb-8">
            {years.map((y) => (
              <button
                key={y}
                onClick={() => setYear(y)}
                className={`px-4 py-2 rounded-full font-Poppins text-sm font-medium ${
                  selectedYear === y
                    ? "bg-brand-600 text-white"
                    : "border border-surface-200 dark:border-surface-700 text-surface-600 dark:text-surface-400"
                }`}
              >
                {y}
              </button>
            ))}
          </div>
        )}

        {isLoading ? (
          <p className="text-center text-sm text-surface-400 font-Poppins">Loading…</p>
        ) : rankers.length === 0 ? (
          <EmptyState
            icon={<FiAward size={28} />}
            title="No rankers yet"
            description="Our CEE toppers will appear here."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {rankers.map((r) => (
              <div
                key={r._id}
                className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-5 shadow-soft-sm dark:shadow-none"
              >
                <div className="flex items-center gap-4">
                  <SafeImage
                    src={r.photo}
                    alt={r.name}
                    width={64}
                    height={64}
                    className="w-16 h-16 rounded-full object-cover shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="font-Poppins font-semibold text-navy dark:text-white truncate">{r.name}</p>
                    <p className="text-sm font-Poppins font-bold text-amber-600">
                      Rank #{r.rank}
                      {r.score != null && (
                        <span className="text-surface-400 font-normal"> · {r.score} marks</span>
                      )}
                    </p>
                    <p className="text-[12px] font-Poppins text-surface-500 truncate">
                      {r.college}
                    </p>
                    {r.district && (
                      <p className="text-[12px] font-Poppins text-surface-400 flex items-center gap-1">
                        <FiMapPin size={11} /> {r.district}
                      </p>
                    )}
                  </div>
                </div>
                {r.message && (
                  <p className="mt-4 text-sm font-Poppins italic text-surface-600 dark:text-surface-300 whitespace-pre-wrap">
                    “{r.message}”
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </main>
      <Footer />
    </div>
  );
};

export default CeeRankersPage;
