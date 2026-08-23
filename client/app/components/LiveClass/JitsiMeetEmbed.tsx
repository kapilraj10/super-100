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

/**
 * Embeds a Jitsi Meet conference directly inside the page using the
 * official external API (iframe). Falls back to opening a new tab
 * when the meeting server cannot be reached.
 */
const JitsiMeetEmbed: FC<Props> = ({ url, displayName }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );

  useEffect(() => {
    let api: { dispose: () => void } | null = null;
    let disposed = false;

    const start = () => {
      try {
        const parsed = new URL(url);
        const domain = parsed.hostname;
        const roomName = parsed.pathname.replace(/^\/+/, "");
        if (!window.JitsiMeetExternalAPI || !roomName) {
          throw new Error("Jitsi unavailable");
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
            DEFAULT_LOGO_URL: "",
            SHOW_JITSI_WATERMARK: false,
          },
        });
        setStatus("ready");
      } catch {
        if (!disposed) setStatus("error");
      }
    };

    const domain = new URL(url).hostname;
    const src = `https://${domain}/external_api.js`;

    if (window.JitsiMeetExternalAPI) {
      start();
    } else {
      const existing = document.querySelector<HTMLScriptElement>(
        `script[src="${src}"]`,
      );
      const script = existing ?? document.createElement("script");
      if (!existing) {
        script.src = src;
        script.async = true;
        document.body.appendChild(script);
      }
      script.addEventListener("load", () => !disposed && start());
      script.addEventListener("error", () => !disposed && setStatus("error"));
    }

    return () => {
      disposed = true;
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
                Could not load the meeting inside this page.
              </p>
              <a
                href={url}
                target="_blank"
                rel="noreferrer"
                className="bg-[#2190ff] text-white px-4 py-2 rounded-lg text-[14px]"
              >
                Open in new tab instead
              </a>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default JitsiMeetEmbed;
