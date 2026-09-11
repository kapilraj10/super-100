import React from "react";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "default" | "success" | "warning" | "danger" | "info" | "purple";
  size?: "sm" | "md";
  className?: string;
}

const variants = {
  default:
    "bg-surface-100 dark:bg-surface-800 text-surface-600 dark:text-surface-400",
  success:
    "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400",
  warning:
    "bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400",
  danger: "bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-400",
  info: "bg-brand-50 dark:bg-brand-950/50 text-brand-700 dark:text-brand-400",
  purple:
    "bg-purple-50 dark:bg-purple-950/50 text-purple-700 dark:text-purple-400",
};

const sizeStyles = {
  sm: "px-2 py-0.5 text-[11px]",
  md: "px-2.5 py-1 text-xs",
};

export default function Badge({
  children,
  variant = "default",
  size = "sm",
  className = "",
}: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center rounded-full font-medium font-Poppins ${variants[variant]} ${sizeStyles[size]} ${className}`}
    >
      {children}
    </span>
  );
}
