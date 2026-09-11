import React from "react";

interface CardProps {
  children: React.ReactNode;
  className?: string;
  hover?: boolean;
  padding?: "none" | "sm" | "md" | "lg";
}

const paddings = {
  none: "",
  sm: "p-4",
  md: "p-6",
  lg: "p-8",
};

export default function Card({
  children,
  className = "",
  hover = false,
  padding = "md",
}: CardProps) {
  return (
    <div
      className={`rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 ${
        hover
          ? "shadow-soft hover:shadow-soft-lg transition-all duration-300 hover:-translate-y-0.5"
          : "shadow-soft dark:shadow-none"
      } ${paddings[padding]} ${className}`}
    >
      {children}
    </div>
  );
}
