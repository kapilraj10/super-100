"use client";
import React from "react";
import { FiBookOpen, FiEdit3, FiTrendingUp, FiRepeat } from "react-icons/fi";
import Reveal from "../ui/Reveal";
import SectionHeading from "./SectionHeading";

const steps = [
  {
    icon: FiBookOpen,
    title: "Learn",
    description: "Work through a course section by section, at your own pace.",
  },
  {
    icon: FiEdit3,
    title: "Practice",
    description: "Test yourself with timed, exam-style quizzes on each topic.",
  },
  {
    icon: FiTrendingUp,
    title: "Review",
    description: "Check your results and analytics to find weak areas.",
  },
  {
    icon: FiRepeat,
    title: "Improve",
    description: "Revisit lessons, join live classes and try again.",
  },
];

const HowItWorks = () => {
  return (
    <section
      aria-labelledby="approach-title"
      className="relative py-20 lg:py-28 bg-navy text-white overflow-hidden"
    >
      <div aria-hidden className="absolute inset-0 bg-grid opacity-40 [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
      <div aria-hidden className="absolute -top-40 right-0 w-[520px] h-[520px] rounded-full bg-brand-500/20 blur-3xl" />

      <div className="container-main relative">
        <Reveal className="text-center max-w-2xl mx-auto">
          <p className="flex items-center justify-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-brand-300 font-Poppins">
            <span aria-hidden className="w-5 h-0.5 rounded-full bg-accent-500" />
            Learning approach
          </p>
          <h2 id="approach-title" className="mt-4 text-[1.75rem] leading-tight sm:text-4xl font-bold font-Josefin tracking-tight">
            A simple loop that builds real progress
          </h2>
          <p className="mt-4 text-base text-surface-300 font-Poppins leading-relaxed">
            Consistency beats cramming. Super 100 is built around a steady
            cycle of learning, practice and reflection.
          </p>
        </Reveal>

        <ol className="mt-14 grid gap-4 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 relative">
          {/* connector line (desktop) */}
          <Reveal aria-hidden className="hidden lg:block absolute top-7 left-[12.5%] right-[12.5%] h-px" as="div">
            <div className="grow-x h-px bg-gradient-to-r from-accent-500 via-brand-400 to-brand-500" />
          </Reveal>

          {steps.map((step, i) => {
            const Icon = step.icon;
            return (
              <Reveal
                as="li"
                key={step.title}
                delay={i * 120}
                className="relative flex lg:flex-col items-start lg:items-center gap-4 lg:gap-0 rounded-2xl lg:rounded-none bg-white/[0.04] lg:bg-transparent border border-white/10 lg:border-0 p-5 lg:p-0 lg:px-4 lg:text-center"
              >
                <span className="relative z-10 shrink-0 w-14 h-14 rounded-2xl bg-white text-navy flex items-center justify-center shadow-lg">
                  <Icon size={22} aria-hidden />
                  <span className="absolute -top-2 -right-2 w-6 h-6 rounded-full bg-accent-600 text-white text-[11px] font-bold font-Poppins flex items-center justify-center">
                    {i + 1}
                  </span>
                </span>
                <div>
                  <h3 className="lg:mt-5 text-lg font-semibold font-Poppins">{step.title}</h3>
                  <p className="mt-1.5 text-sm text-surface-300 font-Poppins leading-relaxed">
                    {step.description}
                  </p>
                </div>
              </Reveal>
            );
          })}
        </ol>
      </div>
    </section>
  );
};

export default HowItWorks;
