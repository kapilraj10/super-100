"use client";
import React from "react";
import Link from "next/link";
import { FiArrowRight, FiZap } from "react-icons/fi";

const CTA = () => {
  return (
    <section className="py-16 lg:py-24">
      <div className="container-main">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 p-10 sm:p-14 lg:p-20 text-center">
          <div className="absolute top-0 left-0 w-full h-full opacity-10">
            <div className="absolute top-10 left-10 w-40 h-40 bg-white rounded-full blur-3xl" />
            <div className="absolute bottom-10 right-10 w-60 h-60 bg-white rounded-full blur-3xl" />
          </div>
          <div className="relative z-10">
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/20 text-white text-xs font-semibold font-Poppins mb-6">
              <FiZap size={14} />
              Start Today
            </div>
            <h2 className="text-3xl sm:text-4xl lg:text-5xl font-bold font-Josefin text-white leading-tight">
              Ready to Ace Your{" "}
              <br className="hidden sm:block" />
              Medical Entrance Exam?
            </h2>
            <p className="mt-6 text-lg text-white/80 font-Poppins max-w-xl mx-auto">
              Join thousands of students who are already preparing smarter with Super100.
            </p>
            <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
              <Link
                href="/courses"
                className="inline-flex items-center gap-2 h-12 px-7 bg-white text-brand-700 text-sm font-semibold font-Poppins rounded-xl hover:bg-white/90 transition-all shadow-lg active:scale-[0.98]"
              >
                Get Started Free
                <FiArrowRight size={16} />
              </Link>
              <Link
                href="/plans"
                className="inline-flex items-center gap-2 h-12 px-7 border border-white/30 text-white text-sm font-semibold font-Poppins rounded-xl hover:bg-white/10 transition-all"
              >
                View Pricing
              </Link>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};

export default CTA;
