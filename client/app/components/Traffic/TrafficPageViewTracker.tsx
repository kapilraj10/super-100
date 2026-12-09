"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

const STORAGE_KEY = "super100:traffic:last-pageview";

export default function TrafficPageViewTracker() {
  const pathname = usePathname();

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!pathname || pathname.startsWith("/admin")) return;
    const endpoint = process.env.NEXT_PUBLIC_SERVER_URI;
    if (!endpoint) return;

    const url = window.location.href;
    const signature = url;
    const now = Date.now();
    try {
      const previous = window.sessionStorage.getItem(STORAGE_KEY);
      if (previous) {
        const parsed = JSON.parse(previous) as { url?: string; at?: number };
        if (parsed.url === signature && typeof parsed.at === "number" && now - parsed.at < 2000) {
          return;
        }
      }
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ url: signature, at: now }));
    } catch {
      // sessionStorage can be unavailable; still send the page view.
    }

    const payload = JSON.stringify({
      url,
      path: pathname,
      referrer: document.referrer || "",
    });

    void fetch(`${endpoint.replace(/\/$/, "")}/traffic/pageview`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: payload,
      credentials: "omit",
      keepalive: true,
    }).catch(() => undefined);
  }, [pathname]);

  return null;
}
