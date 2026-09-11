"use client";
import React from "react";
import { FiTarget, FiBookOpen, FiUsers, FiTrendingUp, FiAward } from "react-icons/fi";

const About = () => {
  const values = [
    {
      icon: <FiTarget size={22} />,
      title: "Mission",
      description:
        "To make quality medical entrance preparation accessible to every student in Nepal — regardless of background or budget.",
    },
    {
      icon: <FiBookOpen size={22} />,
      title: "Smart Question Bank",
      description:
        "Thousands of exam-pattern questions with detailed explanations, built by medical educators who know the entrance exam inside out.",
    },
    {
      icon: <FiUsers size={22} />,
      title: "Community Driven",
      description:
        "Learn alongside thousands of aspiring doctors. Our supportive community keeps you motivated from your first mock test to your final exam.",
    },
    {
      icon: <FiTrendingUp size={22} />,
      title: "Data-Driven Progress",
      description:
        "Detailed analytics on every quiz and lesson help you identify weak areas and track steady improvement week after week.",
    },
  ];

  return (
    <div className="bg-white dark:bg-surface-900">
      <main className="container-main py-14">
        {/* Hero */}
        <div className="text-center max-w-3xl mx-auto mb-16">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400 text-xs font-semibold font-Poppins mb-4">
            <FiAward size={14} />
            Who We Are
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold font-Josefin text-surface-900 dark:text-white leading-tight">
            What is <span className="text-gradient">Super100?</span>
          </h1>
          <div className="mx-auto mt-6 h-1 w-16 rounded-full bg-gradient-to-r from-brand-500 to-purple-500" />
          <p className="mt-6 text-surface-600 dark:text-surface-400 font-Poppins leading-relaxed text-lg">
            Super100 is the premier medical entrance preparation platform in
            Nepal, dedicated to helping aspiring doctors achieve their dream of
            getting into medical school. We combine a curated question bank,
            realistic mock exams, and powerful analytics so every study hour
            counts.
          </p>
        </div>

        {/* Values grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-20">
          {values.map((value, index) => (
            <div
              key={index}
              className="p-7 rounded-3xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 hover:shadow-soft-lg dark:hover:border-surface-700 transition-all"
            >
              <div className="w-12 h-12 rounded-2xl bg-brand-50 dark:bg-brand-950/50 text-brand-600 dark:text-brand-400 flex items-center justify-center mb-4">
                {value.icon}
              </div>
              <h2 className="text-xl font-bold font-Poppins text-surface-900 dark:text-white mb-2">
                {value.title}
              </h2>
              <p className="text-sm text-surface-600 dark:text-surface-400 font-Poppins leading-relaxed">
                {value.description}
              </p>
            </div>
          ))}
        </div>

        {/* Story */}
        <div className="rounded-3xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-8 sm:p-12 mb-20">
          <h2 className="text-2xl font-bold font-Poppins text-surface-900 dark:text-white mb-6">
            Our Story
          </h2>
          <div className="space-y-4 text-surface-600 dark:text-surface-400 font-Poppins leading-relaxed">
            <p>
              Super100 was born from a simple observation: medical entrance
              aspirants in Nepal were memorizing from outdated libraries of past
              questions, with almost no feedback on their real preparedness.
              Students crammed thousands of questions blindly, with no idea
              which topics were actually weak points worth their time.
            </p>
            <p>
              We set out to change that. Super100 is a purpose-built MCQ
              platform where every quiz is timed, scores feed a live
              leaderboard, and detailed analytics reveal exactly where you stand
              — topic by topic, week by week.
            </p>
            <p>
              Today, thousands of students train with Super100 before sitting
              for their entrance exams. We work directly with experienced
              medical educators to keep our question bank accurate, current, and
              closely aligned with the real exam pattern.
            </p>
            <p>
              We believe price should never be a barrier to achieving your
              dreams. That&apos;s why our courses are affordable and our base
              quizzes are free — so anyone, regardless of their financial
              situation, can prepare with confidence.
            </p>
          </div>
          <div className="mt-8 pt-6 border-t border-surface-100 dark:border-surface-800">
            <p className="text-lg font-semibold font-Poppins text-surface-900 dark:text-white">
              The Super100 Team
            </p>
            <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins">
              Educators, developers and doctors building the next standard in
              entrance preparation.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};

export default About;