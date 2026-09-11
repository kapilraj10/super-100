"use client";
import React from "react";
import {
  FiUsers,
  FiBookOpen,
  FiTarget,
  FiAward,
} from "react-icons/fi";

const stats = [
  { icon: <FiUsers size={28} />, value: "10K+", label: "Active Students" },
  { icon: <FiBookOpen size={28} />, value: "50K+", label: "Practice Questions" },
  { icon: <FiTarget size={28} />, value: "500+", label: "Mock Tests" },
  { icon: <FiAward size={28} />, value: "95%", label: "Satisfaction Rate" },
];

const Stats = () => {
  return (
    <section className="py-16 lg:py-20 bg-surface-50/50 dark:bg-surface-900/50">
      <div className="container-main">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
          {stats.map((stat, index) => (
            <div
              key={index}
              className="text-center p-6 rounded-2xl bg-white dark:bg-surface-900 border border-surface-100 dark:border-surface-800 shadow-soft dark:shadow-none"
            >
              <div className="w-14 h-14 rounded-2xl bg-brand-50 dark:bg-brand-950/50 text-brand-600 dark:text-brand-400 flex items-center justify-center mx-auto mb-4">
                {stat.icon}
              </div>
              <p className="text-3xl sm:text-4xl font-bold text-surface-900 dark:text-white font-Josefin">
                {stat.value}
              </p>
              <p className="mt-1 text-sm text-surface-500 dark:text-surface-400 font-Poppins">
                {stat.label}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Stats;
