"use client";
import { useGetHeroDataQuery } from "@/redux/features/layout/layoutApi";
import React, { useEffect, useState } from "react";
import { FiPlus } from "react-icons/fi";
import SectionHeading from "../Route/SectionHeading";
import Reveal from "../ui/Reveal";
import { Skeleton } from "../ui/Skeleton";

type Props = {
  isPage?: boolean;
};

const FAQ = ({ isPage = false }: Props) => {
  const { data, isLoading } = useGetHeroDataQuery("FAQ", {});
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

  // FAQs are managed from the admin panel — hide the block until there are some
  if (!isLoading && questions.length === 0) return null;

  return (
    <section id="faq" aria-labelledby="faq-title" className="scroll-mt-20 py-20 lg:py-28">
      <div className="container-narrow">
        {isPage ? (
          <div className="text-center">
            <p className="text-xs font-semibold uppercase tracking-widest text-brand-600 dark:text-brand-400 font-Poppins">
              FAQ
            </p>
            <h1
              id="faq-title"
              className="mt-3 text-3xl sm:text-4xl font-bold font-Josefin text-navy dark:text-white"
            >
              Frequently asked questions
            </h1>
            <p className="mt-3 text-surface-500 dark:text-surface-400 font-Poppins">
              Everything you need to know about getting started with Super 100.
            </p>
          </div>
        ) : (
          <SectionHeading
            id="faq-title"
            eyebrow="FAQ"
            title="Frequently asked questions"
            description="Everything you need to know about getting started with Super 100."
          />
        )}
        <div className="mt-12 space-y-3">
          {isLoading &&
            Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-[68px] w-full rounded-2xl" />
            ))}
          {questions.map((q, index) => {
            const isOpen = activeQuestion === q._id;
            const panelId = `faq-panel-${q._id}`;
            const buttonId = `faq-button-${q._id}`;
            return (
              <Reveal
                key={q._id}
                delay={Math.min(index, 5) * 60}
                className={`rounded-2xl border transition-colors duration-200 ${
                  isOpen
                    ? "border-brand-200 dark:border-brand-800 bg-[color:var(--brand-bg)] dark:bg-brand-950/30"
                    : "border-surface-200/80 dark:border-surface-800 bg-white dark:bg-surface-900 hover:border-surface-300 dark:hover:border-surface-700"
                }`}
              >
                <h3>
                  <button
                    id={buttonId}
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={panelId}
                    className="flex items-center justify-between gap-6 w-full text-left px-5 sm:px-6 py-5 rounded-2xl focus-ring"
                    onClick={() => toggleQuestion(q._id)}
                  >
                    <span className="font-medium text-navy dark:text-white font-Poppins text-[15px] sm:text-base">
                      {q.question}
                    </span>
                    <span
                      aria-hidden
                      className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 ${
                        isOpen
                          ? "rotate-45 bg-accent-600 text-white"
                          : "bg-surface-100 dark:bg-surface-800 text-surface-500"
                      }`}
                    >
                      <FiPlus size={16} />
                    </span>
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  className={`grid transition-[grid-template-rows] duration-300 ease-out ${
                    isOpen ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
                  }`}
                >
                  <div className="overflow-hidden">
                    <p className="px-5 sm:px-6 pb-5 text-sm text-[color:var(--brand-text)] dark:text-surface-400 font-Poppins leading-relaxed whitespace-pre-line">
                      {q.answer}
                    </p>
                  </div>
                </div>
              </Reveal>
            );
          })}
        </div>
      </div>
    </section>
  );
};

export default FAQ;
