"use client";
import React, { useEffect } from "react";
import { isChunkLoadError, reloadForNewBuild } from "./utils/chunkReload";

// last line of defence: a crash in the root layout / providers themselves.
// It replaces the whole document, so it can't rely on globals.css.
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const staleBuild = isChunkLoadError(error);

  useEffect(() => {
    console.error("App crashed:", error);
    if (staleBuild) reloadForNewBuild();
  }, [error, staleBuild]);

  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          padding: 24,
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
          background: "#fff",
          color: "#102a43",
        }}
      >
        <h2 style={{ margin: 0 }}>
          {staleBuild ? "Updating Super 100…" : "Something went wrong"}
        </h2>
        <p style={{ margin: 0, color: "#627d98", maxWidth: 420 }}>
          {staleBuild
            ? "A new version of the site is available. Reloading the page."
            : "The site hit an unexpected error. Please try again."}
        </p>
        <div style={{ display: "flex", gap: 12 }}>
          <button
            onClick={() => (staleBuild ? window.location.reload() : reset())}
            style={{ background: "#0b7cb8", color: "#fff", border: 0, borderRadius: 12, padding: "10px 20px", fontWeight: 600, cursor: "pointer" }}
          >
            Try again
          </button>
          <a
            href="/"
            style={{ background: "#f0f4f8", color: "#102a43", borderRadius: 12, padding: "10px 20px", fontWeight: 600, textDecoration: "none" }}
          >
            Go home
          </a>
        </div>
      </body>
    </html>
  );
}
