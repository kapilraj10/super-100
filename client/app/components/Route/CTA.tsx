"use client";
import React from "react";
import Link from "next/link";
import { FiArrowRight } from "react-icons/fi";
import Reveal from "../ui/Reveal";

type Props = {
  isLoggedIn: boolean;
  onGetStarted: () => void;
};

const CTA: React.FC<Props> = ({ isLoggedIn, onGetStarted }) => {
  return (
    <section aria-labelledby="cta-title" className="py-20 lg:py-24">
      <div className="container-main">
        <Reveal className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-navy px-6 py-14 sm:px-14 sm:py-16 lg:px-20">
          {/* open-book arcs echoing the logo */}
          <svg
            aria-hidden
            viewBox="0 0 400 160"
            className="absolute -bottom-6 right-0 w-[520px] max-w-[90%] text-white/10"
            fill="none"
            stroke="currentColor"
            strokeWidth="10"
            strokeLinecap="round"
          >
            <path d="M10 150 Q 110 90 200 140 Q 290 90 390 150" />
            <path d="M30 120 Q 120 64 200 110 Q 280 64 370 120" />
            <path d="M50 90 Q 130 40 200 80 Q 270 40 350 90" />
          </svg>
          <div aria-hidden className="absolute -top-20 -left-16 w-64 h-64 rounded-full bg-accent-500/25 blur-3xl" />

          <div className="relative max-w-2xl">
            <h2
              id="cta-title"
              className="text-[1.75rem] leading-tight sm:text-4xl lg:text-[2.75rem] font-bold font-Josefin text-white tracking-tight"
            >
              Ready to make every study hour count?
            </h2>
            <p className="mt-5 text-base sm:text-lg text-white/80 font-Poppins leading-relaxed">
              Create your account to explore courses, take practice quizzes and
              start tracking your progress.
            </p>
            <div className="mt-8 flex flex-col xs:flex-row gap-3">
              {isLoggedIn ? (
                <Link
                  href="/dashboard"
                  className="group inline-flex items-center justify-center gap-2 h-12 px-7 bg-white text-brand-800 text-sm font-semibold font-Poppins rounded-xl hover:bg-brand-50 transition-colors shadow-lg active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-700"
                >
                  Go to my dashboard
                  <FiArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="group inline-flex items-center justify-center gap-2 h-12 px-7 bg-white text-brand-800 text-sm font-semibold font-Poppins rounded-xl hover:bg-brand-50 transition-colors shadow-lg active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-brand-700"
                >
                  Create your account
                  <FiArrowRight size={16} className="transition-transform group-hover:translate-x-0.5" />
                </button>
              )}
              <Link
                href="/courses"
                className="inline-flex items-center justify-center h-12 px-7 border border-white/30 text-white text-sm font-semibold font-Poppins rounded-xl hover:bg-white/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                Browse courses
              </Link>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
};

export default CTA;
