"use client";
import React from "react";
import { FiStar } from "react-icons/fi";

const reviews = [
  {
    name: "Priya Sharma",
    role: "Medical Student",
    rating: 5,
    comment:
      "Super100 helped me crack my medical entrance exam. The mock tests are incredibly realistic and the analytics helped me identify my weak areas.",
  },
  {
    name: "Rahul Patel",
    role: "NEET Aspirant",
    rating: 5,
    comment:
      "The question bank is extensive and well-organized. I improved my score by 30% in just two months of consistent practice.",
  },
  {
    name: "Anisha Gurung",
    role: "CEE Preparation",
    rating: 5,
    comment:
      "The video courses and study materials are top-notch. The platform is easy to use and the progress tracking keeps me motivated.",
  },
];

const Reviews = () => {
  return (
    <section className="py-16 lg:py-24 bg-surface-50/50 dark:bg-surface-900/50">
      <div className="container-main">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold font-Josefin text-surface-900 dark:text-white">
            What Our <span className="text-gradient">Students</span> Say
          </h2>
          <p className="mt-4 text-surface-500 dark:text-surface-400 font-Poppins max-w-2xl mx-auto">
            Hear from students who have transformed their preparation with Super100
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {reviews.map((review, index) => (
            <div
              key={index}
              className="p-6 rounded-2xl bg-white dark:bg-surface-900 border border-surface-100 dark:border-surface-800 shadow-soft dark:shadow-none"
            >
              <div className="flex items-center gap-1 mb-3">
                {Array.from({ length: review.rating }).map((_, i) => (
                  <FiStar
                    key={i}
                    size={16}
                    className="fill-amber-400 text-amber-400"
                  />
                ))}
              </div>
              <p className="text-sm text-surface-600 dark:text-surface-400 font-Poppins leading-relaxed mb-4">
                &ldquo;{review.comment}&rdquo;
              </p>
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-brand-100 dark:bg-brand-900 flex items-center justify-center text-sm font-bold text-brand-600 font-Poppins">
                  {review.name.charAt(0)}
                </div>
                <div>
                  <p className="text-sm font-semibold text-surface-900 dark:text-white font-Poppins">
                    {review.name}
                  </p>
                  <p className="text-xs text-surface-500 font-Poppins">
                    {review.role}
                  </p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};

export default Reviews;
