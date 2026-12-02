import express from "express";
import request from "supertest";

type PerformanceDiagnostics = typeof import("../utils/performanceDiagnostics");

it("keeps diagnostics disabled unless explicitly enabled", () => {
  const previousFlag = process.env.PERFORMANCE_DIAGNOSTICS;
  delete process.env.PERFORMANCE_DIAGNOSTICS;

  try {
    jest.isolateModules(() => {
      const diagnostics =
        require("../utils/performanceDiagnostics") as PerformanceDiagnostics;
      expect(diagnostics.performanceDiagnosticsEnabled).toBe(false);
    });
  } finally {
    if (previousFlag === undefined) {
      delete process.env.PERFORMANCE_DIAGNOSTICS;
    } else {
      process.env.PERFORMANCE_DIAGNOSTICS = previousFlag;
    }
  }
});

describe("opt-in performance diagnostics", () => {
  const previousFlag = process.env.PERFORMANCE_DIAGNOSTICS;
  let diagnostics: PerformanceDiagnostics;

  beforeAll(() => {
    process.env.PERFORMANCE_DIAGNOSTICS = "true";
    jest.isolateModules(() => {
      diagnostics = require("../utils/performanceDiagnostics") as PerformanceDiagnostics;
    });
  });

  afterAll(() => {
    if (previousFlag === undefined) {
      delete process.env.PERFORMANCE_DIAGNOSTICS;
    } else {
      process.env.PERFORMANCE_DIAGNOSTICS = previousFlag;
    }
  });

  it("logs opt-in timings with a route template and without raw path identifiers", async () => {
    const consoleInfo = jest.spyOn(console, "info").mockImplementation(() => undefined);
    const app = express();
    app.use(diagnostics.performanceDiagnosticsMiddleware);
    app.use(
      diagnostics.timeMiddleware(
        "test-middleware",
        (_req, _res, next) => next()
      )
    );
    app.get("/api/v1/items/:id", (_req, res) => {
      diagnostics.recordPerformanceSpan("external", "test-call", 12);
      res.sendStatus(200);
    });

    await request(app).get("/api/v1/items/private-value").expect(200);
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(consoleInfo).toHaveBeenCalledTimes(1);
    const entry = JSON.parse(String(consoleInfo.mock.calls[0][0]));
    expect(entry).toEqual(
      expect.objectContaining({
        event: "performance.request",
        method: "GET",
        route: "GET /api/v1/items/:id",
        statusCode: 200,
        spans: expect.arrayContaining([
          expect.objectContaining({
            category: "middleware",
            name: "test-middleware",
            count: 1,
          }),
          expect.objectContaining({
            category: "external",
            name: "test-call",
            count: 1,
          }),
        ]),
      })
    );
    expect(String(consoleInfo.mock.calls[0][0])).not.toContain("private-value");
    consoleInfo.mockRestore();
  });
});
