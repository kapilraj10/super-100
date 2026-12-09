import {
  beginShutdown,
  isReady,
  isShuttingDown,
  withTimeout,
} from "../utils/lifecycle";

describe("process lifecycle", () => {
  it("reports unready as soon as draining starts", () => {
    expect(isShuttingDown()).toBe(false);
    expect(isReady()).toBe(true);

    beginShutdown();

    expect(isShuttingDown()).toBe(true);
    expect(isReady()).toBe(false);
  });

  it("returns the value when the shutdown step finishes in time", async () => {
    await expect(withTimeout(Promise.resolve("done"), 1_000)).resolves.toBe(
      "done"
    );
  });

  it("stops waiting when a shutdown step hangs", async () => {
    jest.useFakeTimers();
    try {
      const pending = new Promise<void>(() => undefined);
      const result = withTimeout(pending, 1_000);
      jest.advanceTimersByTime(1_001);
      await expect(result).resolves.toBeUndefined();
    } finally {
      jest.useRealTimers();
    }
  });
});
