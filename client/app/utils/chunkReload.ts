// After a new deploy, a tab that was opened earlier still asks for the old
// JS chunks, which no longer exist on the server. That throws a
// ChunkLoadError, and without handling it Next shows "Application error: a
// client-side exception has occurred". Reloading once fetches the new build.
const RELOAD_KEY = "super100:chunk-reload-at";

export const isChunkLoadError = (error: unknown) => {
  const e = error as { name?: string; message?: string } | null;
  const text = `${e?.name ?? ""} ${e?.message ?? ""}`;
  return /ChunkLoadError|Loading chunk [\w-]+ failed|Loading CSS chunk|Failed to fetch dynamically imported module/i.test(
    text
  );
};

// reload at most once a minute so a real outage can't cause a reload loop
export const reloadForNewBuild = () => {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0);
    if (Date.now() - last < 60_000) return false;
    sessionStorage.setItem(RELOAD_KEY, String(Date.now()));
  } catch {
    /* storage blocked — still try once */
  }
  window.location.reload();
  return true;
};
