import express from "express";
import request from "supertest";
import TrafficLog from "../models/trafficLog.model";
import { getTrafficOverview } from "../controllers/traffic.controller";
import { startDb, stopDb } from "./helpers";

jest.mock("../utils/redis", () => ({
  redis: {
    on: jest.fn(),
  },
}));

describe("traffic route performance metrics", () => {
  beforeAll(async () => {
    await startDb();
  });

  afterAll(async () => {
    await stopDb();
  });

  beforeEach(async () => {
    await TrafficLog.deleteMany({});
  });

  it("reports route percentiles and exact status counts without removing overview fields", async () => {
    const now = new Date();
    const from = new Date(now.getTime() - 60_000);
    const to = new Date(now.getTime() + 60_000);
    await TrafficLog.create([
      {
        ip: "8.8.8.8",
        ipVersion: "IPv4",
        endpoint: "/api/v1/courses/:id",
        method: "GET",
        statusCode: 200,
        durationMs: 10,
        createdAt: now,
      },
      {
        ip: "8.8.8.8",
        ipVersion: "IPv4",
        endpoint: "/api/v1/courses/:id",
        method: "GET",
        statusCode: 400,
        durationMs: 20,
        createdAt: now,
      },
      {
        ip: "8.8.8.8",
        ipVersion: "IPv4",
        endpoint: "/api/v1/courses/:id",
        method: "GET",
        statusCode: 500,
        durationMs: 30,
        createdAt: now,
      },
      {
        ip: "8.8.8.8",
        ipVersion: "IPv4",
        endpoint: "/api/v1/courses/:id",
        method: "GET",
        statusCode: 401,
        durationMs: 40,
        createdAt: now,
      },
      {
        ip: "8.8.8.8",
        ipVersion: "IPv4",
        endpoint: "/api/v1/login",
        method: "POST",
        statusCode: 429,
        durationMs: 70,
        createdAt: now,
      },
    ]);

    const app = express();
    app.get("/overview", getTrafficOverview);
    const response = await request(app)
      .get("/overview")
      .query({ from: from.toISOString(), to: to.toISOString() })
      .expect(200);

    const overview = response.body;
    expect(overview.totals.requests).toBe(5);
    expect(overview.totals.failedRequests).toBe(4);
    expect(overview.timeline[0].date).toMatch(
      /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/
    );
    expect(overview.topEndpoints).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          endpoint: "/api/v1/courses/:id",
          requests: 4,
        }),
      ])
    );

    const courseRoute = overview.routeMetrics.find(
      (metric: { endpoint: string; method: string }) =>
        metric.endpoint === "/api/v1/courses/:id" && metric.method === "GET"
    );
    expect(courseRoute).toEqual(
      expect.objectContaining({
        count: 4,
        meanDurationMs: 25,
        statusGroups: { "4xx": 2, "5xx": 1 },
        statusCodes: { "200": 1, "400": 1, "401": 1, "500": 1 },
      })
    );
    expect(courseRoute.p50DurationMs).toEqual(expect.any(Number));
    expect(courseRoute.p95DurationMs).toEqual(expect.any(Number));
    expect(courseRoute.p99DurationMs).toEqual(expect.any(Number));
    expect(courseRoute.p50DurationMs).toBeLessThanOrEqual(
      courseRoute.p95DurationMs
    );
    expect(courseRoute.p95DurationMs).toBeLessThanOrEqual(
      courseRoute.p99DurationMs
    );

    expect(overview.processMetrics.scope).toBe("current-worker");
    expect(overview.processMetrics.rssBytes).toEqual(expect.any(Number));
    expect(overview.processMetrics.heapUsedBytes).toEqual(expect.any(Number));
    for (const delay of Object.values(overview.processMetrics.eventLoopDelayMs)) {
      expect(delay === null || typeof delay === "number").toBe(true);
    }
  });
});
