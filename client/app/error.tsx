"use client";
import React, { useEffect } from "react";
import Link from "next/link";
import { isChunkLoadError, reloadForNewBuild } from "./utils/chunkReload";

// catches any client-side crash inside a page, so the visitor sees a way back
// instead of Next's bare "Application error" screen
export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const staleBuild = isChunkLoadError(error);

  useEffect(() => {
    console.error("Page crashed:", error);
    if (staleBuild) reloadForNewBuild();
  }, [error, staleBuild]);

  return (
    <div className="min-h-[70vh] flex flex-col items-center justify-center gap-5 px-6 text-center bg-white dark:bg-surface-900">
      <h2 className="text-2xl font-bold font-Josefin text-navy dark:text-white">
        {staleBuild ? "Updating Super 100…" : "Something went wrong"}
      </h2>
      <p className="max-w-md text-[15px] font-Poppins text-surface-500 dark:text-surface-400">
        {staleBuild
          ? "A new version of the site is available. Reloading the page."
          : "This page hit an unexpected error. Please try again."}
      </p>
      <div className="flex gap-3">
        <button
          onClick={() => (staleBuild ? window.location.reload() : reset())}
          className="bg-brand-600 hover:bg-brand-700 text-white px-5 py-2.5 rounded-xl text-[14px] font-semibold font-Poppins"
        >
          Try again
        </button>
        <Link
          href="/"
          className="bg-surface-100 hover:bg-surface-200 dark:bg-surface-800 dark:hover:bg-surface-700 text-navy dark:text-white px-5 py-2.5 rounded-xl text-[14px] font-semibold font-Poppins"
        >
          Go home
        </Link>
      </div>
    </div>
  );
}
