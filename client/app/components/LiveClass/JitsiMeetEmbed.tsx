"use client";
import React, { FC, useEffect, useRef, useState } from "react";

declare global {
  interface Window {
    JitsiMeetExternalAPI?: new (
      domain: string,
      options: Record<string, unknown>,
    ) => { dispose: () => void };
  }
}

type Props = {
  /** full meeting URL, e.g. https://meet.jit.si/room-abc123 */
  url: string;
  displayName?: string;
};

// If the in-page meeting has not come up within this window the overlay shows
// a clear "open in new tab" fallback instead of spinning forever.
const READY_TIMEOUT_MS = 15000;

/**
 * Embeds a Jitsi Meet conference directly inside the page using the official
 * external API (iframe). The free meet.jit.si instance is often slow/unstable,
 * so we always surface an "open in new tab" escape hatch, and never rely on a
 * stale <script> tag or a single failed attempt.
 */
const JitsiMeetEmbed: FC<Props> = ({ url, displayName }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    let api: { dispose: () => void } | null = null;
    let disposed = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    const fail = () => {
      if (!disposed) setStatus("error");
    };

    const start = () => {
      if (disposed || !window.JitsiMeetExternalAPI) {
        fail();
        return;
      }
      try {
        const parsed = new URL(url);
        const domain = parsed.hostname;
        const roomName = parsed.pathname.replace(/^\/+/, "");
        if (!roomName) {
          fail();
          return;
        }
        api = new window.JitsiMeetExternalAPI(domain, {
          roomName,
          parentNode: containerRef.current,
          width: "100%",
          height: "100%",
          userInfo: displayName ? { displayName } : undefined,
          configOverwrite: {
            prejoinConfig: { enabled: false },
            startWithAudioMuted: true,
          },
          interfaceConfigOverwrite: {
            SHOW_JITSI_WATERMARK: false,
          },
        });
        setStatus("ready");
      } catch {
        fail();
      }
    };

    // A fresh script element per mount — reusing a previously-loaded/failed
    // <script> and attaching listeners afterwards never fires, which left the
    // overlay stuck on "loading" (black box) on second visits.
    const loadScript = () => {
      const parsed = new URL(url);
      const src = `https://${parsed.hostname}/external_api.js`;
      const script = document.createElement("script");
      script.src = src;
      script.async = true;
      script.addEventListener("load", () => !disposed && start());
      script.addEventListener("error", () => !disposed && fail());
      document.body.appendChild(script);
    };

    if (window.JitsiMeetExternalAPI) {
      start();
    } else {
      loadScript();
    }

    // never hang on "Connecting…" — fall back to a new-tab join after a while
    timer = setTimeout(fail, READY_TIMEOUT_MS);

    return () => {
      disposed = true;
      if (timer) clearTimeout(timer);
      try {
        api?.dispose();
      } catch {
        /* noop */
      }
    };
  }, [url, displayName]);

  return (
    <div className="relative w-full h-full min-h-[420px] bg-black rounded-xl overflow-hidden">
      <div ref={containerRef} className="absolute inset-0" />
      {status !== "ready" && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 text-white">
          {status === "loading" ? (
            <>
              <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
              <p className="text-[14px]">Connecting to the class…</p>
            </>
          ) : (
            <>
              <p className="text-[14px] px-4 text-center">
                The meeting could not start inside this page (the free Jitsi
                server is often slow in Nepal). Join it in a new tab instead.
              </p>
            </>
          )}
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="bg-[#2190ff] hover:bg-[#147dd8] text-white px-5 py-2.5 rounded-lg text-[14px] font-semibold"
          >
            Open meeting in new tab
          </a>
        </div>
      )}
    </div>
  );
};

export default JitsiMeetEmbed;