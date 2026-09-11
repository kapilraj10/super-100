"use client";
import React from "react";

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
  options: { value: string; label: string }[];
  placeholder?: string;
}

export default function Select({
  label,
  error,
  options,
  placeholder = "Select...",
  className = "",
  id,
  ...props
}: SelectProps) {
  const selectId = id || label?.toLowerCase().replace(/\s+/g, "-");

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={selectId}
          className="block text-sm font-medium text-surface-700 dark:text-surface-300 font-Poppins mb-1.5"
        >
          {label}
        </label>
      )}
      <select
        id={selectId}
        className={`w-full h-11 px-4 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border rounded-xl outline-none transition-all duration-150 appearance-none cursor-pointer ${
          error
            ? "border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/10"
            : "border-surface-200 dark:border-surface-700 focus:border-brand-500 dark:focus:border-brand-400 focus:ring-2 focus:ring-brand-500/10"
        } text-surface-900 dark:text-white ${className}`}
        {...props}
      >
        <option value="">{placeholder}</option>
        {options.map((opt) => (
          <option key={opt.value} value={opt.value}>
            {opt.label}
          </option>
        ))}
      </select>
      {error && (
        <p className="mt-1 text-xs text-red-500 font-Poppins">{error}</p>
      )}
    </div>
  );
}
