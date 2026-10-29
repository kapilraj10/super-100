"use client";
import React from "react";
import {
  FiPlayCircle,
  FiClock,
  FiBarChart2,
  FiVideo,
  FiAward,
  FiMessageCircle,
} from "react-icons/fi";
import Reveal from "../ui/Reveal";
import SectionHeading from "./SectionHeading";

// every item maps to a working part of the platform
const features = [
  {
    icon: FiPlayCircle,
    title: "Structured video courses",
    description:
      "Lessons organised into sections, with notes and slides alongside each video and a place to ask questions.",
    tone: "blue",
  },
  {
    icon: FiClock,
    title: "Timed mock tests",
    description:
      "Category-wise quizzes that run against the clock and are scored the moment you submit.",
    tone: "red",
  },
  {
    icon: FiBarChart2,
    title: "Progress analytics",
    description:
      "Your results, attempt history and study time in one dashboard, so you know where to focus next.",
    tone: "blue",
  },
  {
    icon: FiVideo,
    title: "Live classes",
    description:
      "Join scheduled live sessions right from the browser — you're notified when a class is scheduled.",
    tone: "red",
  },
  {
    icon: FiAward,
    title: "Leaderboard",
    description:
      "See how your quiz performance compares with other students preparing for the same exam.",
    tone: "blue",
  },
  {
    icon: FiMessageCircle,
    title: "Mentor messaging",
    description:
      "Stuck on a concept? Message a mentor from your profile and keep the conversation in one place.",
    tone: "red",
  },
];

const tones: Record<string, string> = {
  blue: "bg-brand-50 text-brand-600 dark:bg-brand-900/40 dark:text-brand-300 group-hover:bg-brand-600 group-hover:text-white",
  red: "bg-accent-50 text-accent-600 dark:bg-accent-900/30 dark:text-accent-300 group-hover:bg-accent-600 group-hover:text-white",
};

const Features = () => {
  return (
    <section id="features" aria-labelledby="features-title" className="scroll-mt-20 pt-10 pb-20 lg:pt-14 lg:pb-28">
      <div className="container-main">
        <SectionHeading
          id="features-title"
          eyebrow="Platform"
          title={
            <>
              Everything you need to prepare, <span className="text-accent-600 dark:text-accent-400">in one place</span>
            </>
          }
          description="Super 100 brings learning, practice and feedback together so every study session moves you forward."
        />

        <ul className="mt-14 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-px rounded-3xl overflow-hidden border border-surface-200/80 dark:border-surface-800 bg-surface-200/80 dark:bg-surface-800">
          {features.map((feature, index) => {
            const Icon = feature.icon;
            return (
              <Reveal
                as="li"
                key={feature.title}
                delay={(index % 3) * 90}
                className="group relative bg-white dark:bg-surface-900 p-7 sm:p-8 transition-colors duration-300 hover:bg-[color:var(--brand-bg)] dark:hover:bg-surface-800/60"
              >
                <span
                  className={`w-12 h-12 rounded-xl flex items-center justify-center transition-colors duration-300 ${tones[feature.tone]}`}
                >
                  <Icon size={22} aria-hidden />
                </span>
                <h3 className="mt-5 text-lg font-semibold text-navy dark:text-white font-Poppins">
                  {feature.title}
                </h3>
                <p className="mt-2 text-sm text-[color:var(--brand-text)] dark:text-surface-400 font-Poppins leading-relaxed">
                  {feature.description}
                </p>
              </Reveal>
            );
          })}
        </ul>
      </div>
    </section>
  );
};

export default Features;
