"use client";
import Image from "next/image";
import Link from "next/link";
import React, { FC, useState } from "react";
import { useRouter } from "next/navigation";
import { FiSearch, FiArrowRight, FiBookOpen, FiTarget, FiTrendingUp } from "react-icons/fi";
import img1 from "../../../public/photo.jpg";

type Props = {};

const Hero: FC<Props> = () => {
  const [search, setSearch] = useState("");
  const router = useRouter();

  const handleSearch = () => {
    if (search.trim()) {
      router.push(`/courses?title=${encodeURIComponent(search)}`);
    }
  };

  return (
    <section className="relative overflow-hidden bg-white dark:bg-surface-900">
      {/* Background orbs */}
      <div className="absolute top-20 -left-32 w-[500px] h-[500px] hero-orb rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-10 -right-32 w-[400px] h-[400px] hero-orb rounded-full blur-3xl pointer-events-none" style={{ animationDelay: "4s" }} />

      <div className="container-main py-16 lg:py-24 relative z-10">
        <div className="flex flex-col lg:flex-row items-center gap-12 lg:gap-16">
          {/* Left: Text */}
          <div className="flex-1 text-center lg:text-left">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400 text-xs font-semibold font-Poppins mb-6">
              <FiTarget size={14} />
              Medical Entrance Preparation
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-bold font-Josefin text-surface-900 dark:text-white leading-tight tracking-tight">
              Your Journey to{" "}
              <span className="text-gradient">Medical School</span>{" "}
              Starts Here
            </h1>
            <p className="mt-6 text-lg text-surface-500 dark:text-surface-400 font-Poppins leading-relaxed max-w-xl mx-auto lg:mx-0">
              Prepare for medical entrance exams with structured courses, realistic mock tests,
              powerful practice tools, and performance analytics.
            </p>

            {/* Search */}
            <div className="mt-8 max-w-lg mx-auto lg:mx-0">
              <div className="relative">
                <FiSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-surface-400" size={18} />
                <input
                  type="search"
                  placeholder="Search courses..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && handleSearch()}
                  className="w-full h-14 pl-12 pr-32 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border border-surface-200 dark:border-surface-700 rounded-2xl outline-none transition-all focus:border-brand-500 focus:ring-2 focus:ring-brand-500/10 text-surface-900 dark:text-white placeholder:text-surface-400"
                />
                <button
                  onClick={handleSearch}
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-10 px-5 bg-brand-600 text-white text-sm font-semibold font-Poppins rounded-xl hover:bg-brand-700 transition-all active:scale-[0.98] flex items-center gap-2"
                >
                  Search
                </button>
              </div>
            </div>

            {/* CTAs */}
            <div className="mt-8 flex flex-wrap items-center gap-4 justify-center lg:justify-start">
              <Link
                href="/courses"
                className="inline-flex items-center gap-2 h-12 px-7 bg-brand-600 text-white text-sm font-semibold font-Poppins rounded-xl hover:bg-brand-700 transition-all shadow-brand hover:shadow-brand-lg active:scale-[0.98]"
              >
                Explore Courses
                <FiArrowRight size={16} />
              </Link>
              <Link
                href="/quizzes"
                className="inline-flex items-center gap-2 h-12 px-7 border border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-300 text-sm font-semibold font-Poppins rounded-xl hover:bg-surface-50 dark:hover:bg-surface-800 transition-all"
              >
                Practice Tests
              </Link>
            </div>

            {/* Trust */}
            <div className="mt-10 flex items-center gap-6 justify-center lg:justify-start">
              <div className="flex -space-x-2">
                {[1, 2, 3, 4].map((i) => (
                  <div
                    key={i}
                    className="w-8 h-8 rounded-full bg-brand-100 dark:bg-brand-900 border-2 border-white dark:border-surface-900 flex items-center justify-center text-xs font-bold text-brand-600"
                  >
                    {String.fromCharCode(64 + i)}
                  </div>
                ))}
              </div>
              <div>
                <p className="text-sm font-semibold text-surface-900 dark:text-white font-Poppins">
                  10,000+ Students
                </p>
                <p className="text-xs text-surface-500 font-Poppins">
                  Trust Super100 for their preparation
                </p>
              </div>
            </div>
          </div>

          {/* Right: Visual */}
          <div className="flex-1 relative w-full max-w-lg lg:max-w-none">
            <div className="relative rounded-3xl overflow-hidden shadow-soft-xl dark:shadow-none border border-surface-100 dark:border-surface-800 bg-gradient-to-br from-brand-50 to-brand-100 dark:from-surface-800 dark:to-surface-900 p-8">
              <Image
                src={img1}
                width={900}
                height={600}
                alt="Super100 Platform"
                className="w-full h-auto object-contain rounded-2xl"
              />
              {/* Floating stats */}
              <div className="absolute bottom-6 left-6 right-6">
                <div className="bg-white/90 dark:bg-surface-800/90 backdrop-blur-sm rounded-2xl p-4 flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center text-emerald-600">
                      <FiTrendingUp size={18} />
                    </div>
                    <div>
                      <p className="text-xs text-surface-500 font-Poppins">Avg Score</p>
                      <p className="text-sm font-bold text-surface-900 dark:text-white font-Poppins">85%</p>
                    </div>
                  </div>
                  <div className="w-px h-8 bg-surface-200 dark:bg-surface-700" />
                  <div className="flex items-center gap-2">
                    <div className="w-10 h-10 rounded-xl bg-brand-50 dark:bg-brand-950/50 flex items-center justify-center text-brand-600">
                      <FiBookOpen size={18} />
                    </div>
                    <div>
                      <p className="text-xs text-surface-500 font-Poppins">Questions</p>
                      <p className="text-sm font-bold text-surface-900 dark:text-white font-Poppins">50K+</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default Hero;
