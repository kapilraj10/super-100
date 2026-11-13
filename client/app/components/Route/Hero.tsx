"use client";
import Link from "next/link";
import React, { FC, useState } from "react";
import { useRouter } from "next/navigation";
import {
  FiSearch,
  FiArrowRight,
  FiPlayCircle,
  FiClock,
  FiVideo,
  FiAward,
  FiCheck,
  FiBookOpen,
  FiEdit3,
  FiTarget,
} from "react-icons/fi";

type Props = {
  isLoggedIn: boolean;
  onGetStarted: () => void;
};

const delay = (ms: number) => ({ "--enter-delay": `${ms}ms` }) as React.CSSProperties;

const pillars = [
  { label: "Learn", text: "Expert classes", icon: FiBookOpen, tone: "bg-brand-50 dark:bg-brand-900/40 text-brand-600" },
  { label: "Practice", text: "Daily questions", icon: FiEdit3, tone: "bg-accent-50 dark:bg-accent-900/30 text-accent-600" },
  { label: "Succeed", text: "Mock tests", icon: FiTarget, tone: "bg-amber-50 dark:bg-amber-900/30 text-amber-500" },
];

const Hero: FC<Props> = ({ isLoggedIn, onGetStarted }) => {
  const [search, setSearch] = useState("");
  const router = useRouter();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (search.trim()) {
      router.push(`/courses?title=${encodeURIComponent(search.trim())}`);
    }
  };

  return (
    <section aria-labelledby="hero-title" className="relative">
      <div className="container-main pt-8 pb-12 sm:pt-12 lg:pt-16 lg:pb-16 relative z-10">
        <div className="grid lg:grid-cols-[1.05fr_1fr] items-center gap-12 lg:gap-14">
          {/* Copy */}
          <div className="text-center lg:text-left">
            <p
              className="enter inline-flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-full bg-white dark:bg-surface-800 border border-surface-200/80 dark:border-surface-700 text-xs font-semibold font-Poppins text-surface-700 dark:text-surface-200 shadow-soft"
              style={delay(0)}
            >
              <span className="px-2 py-0.5 rounded-full bg-accent-50 dark:bg-accent-900/40 text-accent-700 dark:text-accent-300">
                CEE
              </span>
              <span className="uppercase tracking-wider">Your CEE preparation partner</span>
            </p>

            <h1
              id="hero-title"
              className="enter mt-6 text-[2.3rem] leading-[1.1] sm:text-5xl lg:text-[3.8rem] lg:leading-[1.04] font-bold font-Josefin tracking-tight text-navy dark:text-white"
              style={delay(80)}
            >
              Your{" "}
              <span className="relative whitespace-nowrap text-accent-600 dark:text-accent-400">
                Medical Career
                <svg
                  aria-hidden
                  viewBox="0 0 300 12"
                  preserveAspectRatio="none"
                  className="absolute left-0 -bottom-1.5 w-full h-2.5 text-brand-500/70"
                >
                  <path d="M2 9 C 80 2, 220 2, 298 7" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
                </svg>
              </span>
              <br />
              Starts Here.
            </h1>

            <p
              className="enter mt-6 text-base sm:text-lg text-[color:var(--brand-text)] dark:text-surface-300 font-Poppins leading-relaxed max-w-xl mx-auto lg:mx-0"
              style={delay(160)}
            >
              Every great doctor was once an aspirant with a dream. Let Super 100
              guide your journey from preparation to success — for MBBS, BDS,
              Nursing, BPH, BPharm and every healthcare program.
            </p>

            {/* CTAs */}
            <div className="mt-8 flex flex-col xs:flex-row items-stretch xs:items-center gap-3 justify-center lg:justify-start">
              {isLoggedIn ? (
                <Link
                  href="/dashboard"
                  className="enter group inline-flex items-center justify-center gap-2 h-12 px-7 bg-accent-600 text-white text-sm font-semibold font-Poppins rounded-xl shadow-accent hover:bg-accent-700 transition-all active:scale-[0.98] focus-ring"
                  style={delay(240)}
                >
                  Continue Learning
                  <FiArrowRight className="transition-transform group-hover:translate-x-0.5" size={16} />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="enter group inline-flex items-center justify-center gap-2 h-12 px-7 bg-accent-600 text-white text-sm font-semibold font-Poppins rounded-xl shadow-accent hover:bg-accent-700 transition-all active:scale-[0.98] focus-ring"
                  style={delay(240)}
                >
                  Start Your CEE Preparation
                  <FiArrowRight className="transition-transform group-hover:translate-x-0.5" size={16} />
                </button>
              )}
              <Link
                href="/courses"
                className="enter inline-flex items-center justify-center gap-2 h-12 px-7 bg-white dark:bg-surface-800 border border-surface-200 dark:border-surface-700 text-navy dark:text-white text-sm font-semibold font-Poppins rounded-xl hover:border-brand-300 hover:text-brand-700 dark:hover:text-brand-300 transition-all active:scale-[0.98] focus-ring"
                style={delay(320)}
              >
                <FiPlayCircle size={16} />
                Explore Courses
              </Link>
            </div>

            {/* Learn · Practice · Succeed */}
            <ul
              className="enter mt-8 grid grid-cols-3 gap-2 sm:gap-3 max-w-md mx-auto lg:mx-0"
              style={delay(360)}
            >
              {pillars.map(({ label, text, icon: Icon, tone }) => (
                <li
                  key={label}
                  className="flex flex-col items-center lg:items-start gap-1.5 rounded-2xl bg-white/80 dark:bg-surface-800/60 border border-surface-200/80 dark:border-surface-700 px-3 py-3"
                >
                  <span className={`w-8 h-8 rounded-lg flex items-center justify-center ${tone}`}>
                    <Icon size={15} aria-hidden />
                  </span>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-navy dark:text-white font-Poppins">
                    {label}
                  </span>
                  <span className="text-[11px] sm:text-xs text-surface-500 dark:text-surface-400 font-Poppins leading-tight">
                    {text}
                  </span>
                </li>
              ))}
            </ul>

            {/* Course search (existing behaviour) */}
            <form
              role="search"
              onSubmit={handleSearch}
              className="enter mt-6 max-w-md mx-auto lg:mx-0"
              style={delay(400)}
            >
              <label htmlFor="hero-search" className="sr-only">
                Search courses
              </label>
              <div className="relative">
                <FiSearch className="absolute left-4 top-1/2 -translate-y-1/2 text-surface-400" size={17} aria-hidden />
                <input
                  id="hero-search"
                  type="search"
                  placeholder="Search courses…"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full h-12 pl-11 pr-24 text-sm font-Poppins bg-white/80 dark:bg-surface-800/60 border border-surface-200 dark:border-surface-700 rounded-xl outline-none transition-all focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 text-navy dark:text-white placeholder:text-surface-400"
                />
                <button
                  type="submit"
                  className="absolute right-1.5 top-1/2 -translate-y-1/2 h-9 px-4 bg-brand-600 text-white text-xs font-semibold font-Poppins rounded-lg hover:bg-brand-700 transition-colors focus-ring"
                >
                  Search
                </button>
              </div>
            </form>
          </div>

          {/* Illustrative dashboard preview */}
          <div className="enter relative mx-auto w-full max-w-[540px]" style={delay(200)}>
            <DashboardPreview />
          </div>
        </div>
      </div>
    </section>
  );
};

/**
 * A stylised, decorative preview of the student dashboard. It is an
 * illustration (aria-hidden + caption), not live data.
 */
const DashboardPreview = () => {
  const bars = [38, 54, 46, 68, 60, 82, 74];

  return (
    <figure className="relative">
      {/* soft glow */}
      <div aria-hidden className="absolute -inset-6 sm:-inset-10 rounded-[2.5rem] bg-gradient-to-br from-brand-200/60 via-transparent to-accent-200/50 dark:from-brand-800/30 dark:to-accent-900/20 blur-2xl" />

      <div aria-hidden className="relative rounded-3xl border border-white/70 dark:border-surface-700 bg-white/90 dark:bg-surface-800/90 shadow-card p-4 sm:p-5">
        {/* window chrome */}
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-accent-400" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-300" />
            <span className="w-2.5 h-2.5 rounded-full bg-brand-400" />
          </div>
          <span className="text-[11px] font-Poppins text-surface-400">My dashboard</span>
        </div>

        <div className="grid grid-cols-5 gap-3">
          {/* weekly practice chart */}
          <div className="col-span-3 rounded-2xl bg-[color:var(--brand-bg)] dark:bg-surface-900/60 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-surface-500 font-Poppins">
              Weekly practice
            </p>
            <div className="mt-4 flex items-end gap-1.5 h-24 sm:h-28">
              {bars.map((h, i) => (
                <div
                  key={i}
                  className={`grow-y flex-1 rounded-t-md ${i === 5 ? "bg-accent-500" : "bg-brand-400/80 dark:bg-brand-500/70"}`}
                  style={{ height: `${h}%`, "--grow-delay": `${500 + i * 70}ms` } as React.CSSProperties}
                />
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-surface-400 font-Poppins">
              {["M", "T", "W", "T", "F", "S", "S"].map((d, i) => (
                <span key={i} className="flex-1 text-center">{d}</span>
              ))}
            </div>
          </div>

          {/* subject progress */}
          <div className="col-span-2 rounded-2xl border border-surface-100 dark:border-surface-700 p-4 flex flex-col justify-between">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-surface-500 font-Poppins">
              Syllabus
            </p>
            {[
              { label: "Biology", v: 0.72, c: "bg-accent-500" },
              { label: "Chemistry", v: 0.56, c: "bg-brand-500" },
              { label: "Physics", v: 0.44, c: "bg-brand-700" },
            ].map((s) => (
              <div key={s.label} className="mt-2">
                <p className="text-[11px] font-medium text-surface-700 dark:text-surface-200 font-Poppins">{s.label}</p>
                <div className="mt-1 h-1.5 rounded-full bg-surface-100 dark:bg-surface-700 overflow-hidden">
                  <div className={`grow-x h-full rounded-full ${s.c}`} style={{ "--grow": s.v } as React.CSSProperties} />
                </div>
              </div>
            ))}
          </div>

          {/* next items */}
          <div className="col-span-5 grid sm:grid-cols-2 gap-3">
            <div className="flex items-center gap-3 rounded-2xl border border-surface-100 dark:border-surface-700 p-3">
              <span className="w-10 h-10 shrink-0 rounded-xl bg-accent-50 dark:bg-accent-900/30 text-accent-600 flex items-center justify-center">
                <FiClock size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-navy dark:text-white font-Poppins truncate">Timed quiz</p>
                <p className="text-[11px] text-surface-500 font-Poppins truncate">Exam-style · auto-scored</p>
              </div>
            </div>
            <div className="hidden sm:flex items-center gap-3 rounded-2xl border border-surface-100 dark:border-surface-700 p-3">
              <span className="w-10 h-10 shrink-0 rounded-xl bg-brand-50 dark:bg-brand-900/40 text-brand-600 flex items-center justify-center">
                <FiVideo size={18} />
              </span>
              <div className="min-w-0">
                <p className="text-xs font-semibold text-navy dark:text-white font-Poppins truncate">Live class</p>
                <p className="text-[11px] text-surface-500 font-Poppins truncate">Join from your browser</p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* floating chips */}
      <div aria-hidden className="float-slow absolute -left-3 sm:-left-8 top-[38%] hidden xs:flex items-center gap-2 rounded-2xl bg-white dark:bg-surface-800 border border-surface-100 dark:border-surface-700 shadow-card px-3 py-2.5">
        <span className="w-7 h-7 rounded-lg bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 flex items-center justify-center">
          <FiCheck size={15} />
        </span>
        <span className="text-[11px] font-semibold text-navy dark:text-white font-Poppins">Quiz submitted</span>
      </div>
      <div aria-hidden className="float-slower absolute -right-2 sm:-right-6 -bottom-5 hidden xs:flex items-center gap-2 rounded-2xl bg-white dark:bg-surface-800 border border-surface-100 dark:border-surface-700 shadow-card px-3 py-2.5">
        <span className="w-7 h-7 rounded-lg bg-amber-50 dark:bg-amber-900/30 text-amber-500 flex items-center justify-center">
          <FiAward size={15} />
        </span>
        <span className="text-[11px] font-semibold text-navy dark:text-white font-Poppins">Leaderboard</span>
      </div>

      <figcaption className="sr-only">Illustrative preview of the Super 100 student dashboard</figcaption>
    </figure>
  );
};

export default Hero;
