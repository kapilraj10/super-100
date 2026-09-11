import React from "react";

const Loader = () => {
  return (
    <div className="flex justify-center items-center min-h-screen bg-white dark:bg-surface-900">
      <div className="flex flex-col items-center gap-4">
        <div className="relative w-12 h-12">
          <div className="absolute inset-0 rounded-full border-4 border-brand-100 dark:border-brand-900" />
          <div className="absolute inset-0 rounded-full border-4 border-transparent border-t-brand-600 animate-spin" />
        </div>
        <span className="font-Poppins text-sm font-medium text-surface-400 animate-pulse">
          Loading...
        </span>
      </div>
    </div>
  );
};

export default Loader;