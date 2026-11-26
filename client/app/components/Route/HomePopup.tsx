"use client";
import React, { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { FiX } from "react-icons/fi";
import { useGetActivePopupQuery } from "@/redux/features/popups/popupsApi";

const SEEN_KEY = "super100:seenPopup";

// re-check now and then so a popup sent while someone is already browsing still appears
const POLL_MS = 2 * 60 * 1000;

// the admin's latest active popup, shown once per visitor (until a new one is sent)
// on every page of the site except the admin panel
const HomePopup = () => {
  const pathname = usePathname();
  // never cover the admin panel, a live class, or a quiz in progress
  const isAdmin =
    !!pathname &&
    (pathname.startsWith("/admin") ||
      pathname.startsWith("/meeting") ||
      pathname.startsWith("/mobile-meeting") ||
      /^\/quizzes\/[^/]+\/take/.test(pathname));
  const { data } = useGetActivePopupQuery(undefined, { skip: isAdmin, pollingInterval: POLL_MS });
  const popup = isAdmin ? undefined : data?.popup;
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!popup) return;
    let seen: string | null = null;
    try {
      seen = localStorage.getItem(SEEN_KEY);
    } catch {}
    if (seen === popup._id) return;
    // short delay so the popup doesn't cover the page before it paints
    const timer = setTimeout(() => setOpen(true), 800);
    return () => clearTimeout(timer);
  }, [popup]);

  const close = () => {
    setOpen(false);
    try {
      if (popup) localStorage.setItem(SEEN_KEY, popup._id);
    } catch {}
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open || !popup) return null;

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4"
      onClick={close}
      role="dialog"
      aria-modal="true"
      aria-labelledby="home-popup-title"
    >
      <div
        className="relative w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white dark:bg-surface-900 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={close}
          aria-label="Close"
          className="absolute top-3 right-3 z-10 p-1.5 rounded-full bg-black/40 text-white hover:bg-black/60"
        >
          <FiX size={18} />
        </button>
        {popup.image?.url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={popup.image.url} alt="" className="w-full max-h-[50vh] object-contain bg-surface-50 dark:bg-surface-800" />
        )}
        <div className="p-6">
          <h2
            id="home-popup-title"
            className="text-xl font-bold font-Josefin text-navy dark:text-white pr-6"
          >
            {popup.title}
          </h2>
          {popup.message && (
            <p className="mt-2 text-[15px] font-Poppins text-surface-600 dark:text-surface-300 whitespace-pre-wrap">
              {popup.message}
            </p>
          )}
          <div className="mt-5 flex justify-end gap-3">
            <button
              onClick={close}
              className="px-4 h-10 rounded-xl font-Poppins text-sm border border-surface-200 dark:border-surface-700 text-surface-700 dark:text-surface-300"
            >
              Close
            </button>
            {popup.linkUrl && (
              <a
                href={popup.linkUrl}
                onClick={close}
                className="inline-flex items-center px-4 h-10 rounded-xl font-Poppins text-sm font-medium bg-brand-600 hover:bg-brand-700 text-white"
              >
                {popup.linkText || "Learn more"}
              </a>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default HomePopup;
