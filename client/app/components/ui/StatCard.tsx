import React from "react";

interface StatCardProps {
  label: string;
  value: string | number;
  icon: React.ReactNode;
  trend?: { value: number; isPositive: boolean };
  color?: "blue" | "green" | "purple" | "orange" | "red";
}

const colors = {
  blue: "bg-brand-50 dark:bg-brand-950/50 text-brand-600 dark:text-brand-400",
  green:
    "bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400",
  purple:
    "bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400",
  orange:
    "bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400",
  red: "bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400",
};

export default function StatCard({
  label,
  value,
  icon,
  trend,
  color = "blue",
}: StatCardProps) {
  return (
    <div className="rounded-2xl border border-surface-100 dark:border-surface-800 bg-white dark:bg-surface-900 p-5 shadow-soft dark:shadow-none transition-all duration-300 hover:shadow-soft-lg hover:-translate-y-0.5">
      <div className="flex items-start justify-between">
        <div className="flex-1 min-w-0">
          <p className="text-sm font-medium text-surface-500 dark:text-surface-400 font-Poppins truncate">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold text-surface-900 dark:text-white font-Poppins">
            {value}
          </p>
          {trend && (
            <div className="mt-1 flex items-center gap-1">
              <span
                className={`text-xs font-medium font-Poppins ${
                  trend.isPositive ? "text-emerald-600" : "text-red-500"
                }`}
              >
                {trend.isPositive ? "+" : ""}
                {trend.value}%
              </span>
              <span className="text-xs text-surface-400 font-Poppins">
                vs last week
              </span>
            </div>
          )}
        </div>
        <div
          className={`flex-shrink-0 w-11 h-11 rounded-xl flex items-center justify-center ${colors[color]}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}
