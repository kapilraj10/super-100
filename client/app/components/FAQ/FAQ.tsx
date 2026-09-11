"use client";
import { useGetHeroDataQuery } from "@/redux/features/layout/layoutApi";
import React, { useEffect, useState } from "react";
import { FiPlus, FiMinus } from "react-icons/fi";

type Props = {};

const FAQ = (props: Props) => {
  const { data } = useGetHeroDataQuery("FAQ", {});
  const [activeQuestion, setActiveQuestion] = useState<string | null>(null);
  const [questions, setQuestions] = useState<any[]>([]);

  useEffect(() => {
    if (data) {
      setQuestions(data.layout?.faq || []);
      if (data.layout?.faq?.[0]?._id) {
        setActiveQuestion(data.layout.faq[0]._id);
      }
    }
  }, [data]);

  const toggleQuestion = (id: string) => {
    setActiveQuestion(activeQuestion === id ? null : id);
  };

  return (
    <section className="py-16 lg:py-24">
      <div className="container-narrow">
        <div className="text-center mb-12">
          <h2 className="text-3xl sm:text-4xl font-bold font-Josefin text-surface-900 dark:text-white">
            Frequently Asked <span className="text-gradient">Questions</span>
          </h2>
          <p className="mt-4 text-surface-500 dark:text-surface-400 font-Poppins">
            Everything you need to know about Super100
          </p>
        </div>
        <div className="space-y-4">
          {questions?.map((q) => {
            const isOpen = activeQuestion === q._id;
            return (
              <div
                key={q._id}
                className={`rounded-2xl border transition-all duration-200 ${
                  isOpen
                    ? "border-brand-200 dark:border-brand-900 bg-brand-50/50 dark:bg-brand-950/20"
                    : "border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900"
                }`}
              >
                <button
                  className="flex items-center justify-between w-full text-left px-6 py-5 focus:outline-none focus-ring rounded-2xl"
                  onClick={() => toggleQuestion(q._id)}
                >
                  <span className="font-medium text-surface-900 dark:text-white font-Poppins text-[15px] sm:text-base">
                    {q.question}
                  </span>
                  <span className="ml-6 flex-shrink-0">
                    {isOpen ? (
                      <FiMinus className="h-5 w-5 text-brand-600" />
                    ) : (
                      <FiPlus className="h-5 w-5 text-surface-400" />
                    )}
                  </span>
                </button>
                <div
                  className={`overflow-hidden transition-all duration-300 ${
                    isOpen ? "max-h-96" : "max-h-0"
                  }`}
                >
                  <p className="px-6 pb-5 text-sm text-surface-600 dark:text-surface-400 font-Poppins leading-relaxed border-t border-brand-100 dark:border-brand-900/50 pt-4">
                    {q.answer}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default FAQ;