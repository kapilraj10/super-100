"use client";
import React from "react";
import Link from "next/link";
import {
  FiTarget,
  FiBookOpen,
  FiTrendingUp,
  FiCheckCircle,
  FiClock,
  FiBarChart2,
} from "react-icons/fi";

const features = [
  {
    icon: <FiTarget size={24} />,
    title: "Smart Question Bank",
    description:
      "Access thousands of MCQs organized by subject, topic, and difficulty level.",
    color: "blue",
  },
  {
    icon: <FiBookOpen size={24} />,
    title: "Mock Exams",
    description:
      "Take realistic timed mock tests that simulate actual entrance exam conditions.",
    color: "purple",
  },
  {
    icon: <FiBarChart2 size={24} />,
    title: "Performance Analytics",
    description:
      "Track your progress with detailed analytics and identify areas for improvement.",
    color: "green",
  },
  {
    icon: <FiTrendingUp size={24} />,
    title: "Adaptive Learning",
    description:
      "Personalized recommendations based on your strengths and weaknesses.",
    color: "orange",
  },
  {
    icon: <FiClock size={24} />,
    title: "Video Courses",
    description:
      "Learn from expert instructors through structured video lessons.",
    color: "red",
  },
  {
    icon: <FiCheckCircle size={24} />,
    title: "Study Materials",
    description:
      "Comprehensive study materials and notes to supplement your preparation.",
    color: "blue",
  },
];

const colorMap: Record<string, string> = {
  blue: "bg-brand-50 dark:bg-brand-950/50 text-brand-600 dark:text-brand-400",
  purple:
    "bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400",
  green:
    "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400",
  orange:
    "bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400",
  red: "bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400",
};

const Features = () => {
  return (
    <section className="py-16 lg:py-24">
      <div className="container-main">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold font-Josefin text-surface-900 dark:text-white">
            Everything You Need to{" "}
            <span className="text-gradient">Succeed</span>
          </h2>
          <p className="mt-4 text-surface-500 dark:text-surface-400 font-Poppins max-w-2xl mx-auto">
            A complete platform designed to maximize your medical entrance exam preparation
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {features.map((feature, index) => (
            <div
              key={index}
              className="group p-6 rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 hover:shadow-soft-lg transition-all duration-300 hover:-translate-y-0.5"
            >
              <div
                className={`w-12 h-12 rounded-xl flex items-center justify-center ${colorMap[feature.color]} mb-4 group-hover:scale-110 transition-transform`}
              >
                {feature.icon}
              </div>
              <h3 className="text-lg font-semibold text-surface-900 dark:text-white font-Poppins mb-2">
                {feature.title}
              </h3>
              <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins leading-relaxed">
                {feature.description}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Features;
