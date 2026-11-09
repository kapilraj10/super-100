"use client";
import React from "react";
import Link from "next/link";
import { FiClock, FiList, FiLayers, FiAward, FiLock, FiArrowRight } from "react-icons/fi";
import Badge from "../ui/Badge";
import { Quiz } from "@/app/types";
import { isMockClosed, mockNotice } from "./mockNotice";

interface QuizCardProps {
  quiz: Quiz;
}

const QuizCard: React.FC<QuizCardProps> = ({ quiz }) => {
  const difficultyColor =
    quiz.difficulty === "easy"
      ? "success"
      : quiz.difficulty === "medium"
        ? "warning"
        : "danger";
  const notice = mockNotice(quiz);

  return (
    <Link
      href={`/quizzes/${quiz._id}`}
      className="group block h-full"
    >
      <div className="h-full rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-5 shadow-soft dark:shadow-none transition-all duration-300 group-hover:shadow-soft-lg group-hover:-translate-y-1">
        <div className="flex items-center justify-between mb-3">
          <Badge variant="info">{quiz.unit ? `${quiz.category} · ${quiz.unit}` : quiz.category}</Badge>
          <div className="flex items-center gap-2">
            {quiz.isPremium && (
              <Badge variant="warning">
                <FiLock size={10} className="mr-1" /> PRO
              </Badge>
            )}
            <Badge variant={difficultyColor as any}>
              {quiz.difficulty}
            </Badge>
          </div>
        </div>
        <h3 className="text-lg font-semibold text-navy dark:text-white font-Poppins mb-1">
          {quiz.title}
        </h3>
        <p className="text-sm text-surface-500 dark:text-surface-400 font-Poppins line-clamp-2 mb-4 leading-relaxed">
          {quiz.description || "Test your knowledge with this quiz."}
        </p>
        {notice && (
          <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 font-Poppins mb-3">
            Mock Test · {notice}
          </p>
        )}
        <div className="flex items-center justify-between pt-3 border-t border-surface-100 dark:border-surface-800">
          <div className="flex gap-3 text-xs text-surface-500 dark:text-surface-400 font-Poppins">
            <span className="flex items-center gap-1">
              <FiList size={13} />
              {quiz.questionCount} Qs
            </span>
            <span className="flex items-center gap-1">
              <FiClock size={13} />
              {quiz.durationMinutes}m
            </span>
            <span className="flex items-center gap-1">
              <FiAward size={13} />
              {quiz.totalMarks} marks
            </span>
          </div>
          <span className="flex items-center gap-1 text-sm font-semibold text-brand-600 dark:text-brand-400 font-Poppins">
            {isMockClosed(quiz) ? "View" : "Start Quiz"}
            <FiArrowRight size={14} className="group-hover:translate-x-0.5 transition-transform" />
          </span>
        </div>
      </div>
    </Link>
  );
};

export default QuizCard;