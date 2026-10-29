"use client";
import React from "react";

interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

export default function Input({
  label,
  error,
  hint,
  leftIcon,
  rightIcon,
  className = "",
  id,
  ...props
}: InputProps) {
  const inputId = id || label?.toLowerCase().replace(/\s+/g, "-");
  const messageId = inputId ? `${inputId}-message` : undefined;

  return (
    <div className="w-full">
      {label && (
        <label
          htmlFor={inputId}
          className="block text-sm font-medium text-surface-700 dark:text-surface-300 font-Poppins mb-1.5"
        >
          {label}
        </label>
      )}
      <div className="relative">
        {leftIcon && (
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-surface-400">
            {leftIcon}
          </div>
        )}
        <input
          id={inputId}
          className={`w-full h-11 px-4 text-sm font-Poppins bg-surface-50 dark:bg-surface-800/50 border rounded-xl outline-none transition-all duration-150 ${
            error
              ? "border-red-500 focus:border-red-500 focus:ring-2 focus:ring-red-500/10"
              : "border-surface-200 dark:border-surface-700 focus:border-brand-500 dark:focus:border-brand-400 focus:ring-2 focus:ring-brand-500/10"
          } text-navy dark:text-white placeholder:text-surface-400 dark:placeholder:text-surface-500 ${
            leftIcon ? "pl-10" : ""
          } ${rightIcon ? "pr-10" : ""} ${className}`}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? messageId : undefined}
          {...props}
        />
        {rightIcon && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 text-surface-400 cursor-pointer">
            {rightIcon}
          </div>
        )}
      </div>
      {error && (
        <p id={messageId} role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400 font-Poppins">{error}</p>
      )}
      {hint && !error && (
        <p id={messageId} className="mt-1 text-xs text-surface-500 dark:text-surface-400 font-Poppins">{hint}</p>
      )}
    </div>
  );
}
