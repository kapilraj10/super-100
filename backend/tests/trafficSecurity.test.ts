import express from "express";
import request from "supertest";
import { redis } from "../utils/redis";
import {
  addBlockToRedis,
  assertBlockDoesNotIncludeAdmin,
  ensureActiveIPBlocksLoaded,
  findMatchingIPBlock,
  parseBlockNetwork,
} from "../utils/ipBlock";
import {
  normalizeTrafficEndpoint,
  recordPageView,
  trafficCollector,
} from "../middleware/trafficCollector";
import { ipBlockEnforcement } from "../middleware/ipBlockEnforcement";
import { requireSuperAdmin } from "../middleware/permissions";
import TrafficLog from "../models/trafficLog.model";
import IPReputation from "../models/ipReputation.model";
import SecurityEvent from "../models/securityEvent.model";
import IPBlock from "../models/ipBlock.model";

const redisValues = new Map<string, string>();
const redisSets = new Map<string, Set<string>>();

jest.mock("../utils/redis", () => {
  const handlers = new Map<string, () => void>();
  return {
  redis: {
    __handlers: handlers,
    on: jest.fn((event: string, handler: () => void) => {
      handlers.set(event, handler);
    }),
    eval: jest.fn().mockResolvedValue(1),
    set: jest.fn().mockResolvedValue("OK"),
    del: jest.fn(async (...keys: string[]) => {
      keys.forEach((key) => redisValues.delete(key));
      return keys.length;
    }),
    smembers: jest.fn(async (key: string) => [
      ...(redisSets.get(key) ?? new Set<string>()),
    ]),
    mget: jest.fn(async (...keys: string[]) =>
      keys.map((key) => redisValues.get(key) ?? null)
    ),
    multi: jest.fn(() => {
      const operations: Array<() => void> = [];
      const chain = {
        set: (key: string, value: string) => {
          operations.push(() => redisValues.set(key, value));
          return chain;
        },
        sadd: (key: string, ...members: string[]) => {
          operations.push(() => {
            const values = redisSets.get(key) ?? new Set<string>();
            members.forEach((member) => values.add(member));
            redisSets.set(key, values);
          });
          return chain;
        },
        exec: async () => {
          operations.forEach((operation) => operation());
          return operations.map(() => [null, "OK"]);
        },
      };
      return chain;
    }),
  },
  };
});

jest.mock("../models/trafficLog.model", () => ({
  __esModule: true,
  default: { create: jest.fn().mockResolvedValue({}) },
}));
jest.mock("../models/ipReputation.model", () => ({
  __esModule: true,
  default: {
    find: jest.fn().mockResolvedValue([]),
    findOneAndUpdate: jest.fn().mockResolvedValue({ riskScore: 0 }),
    updateOne: jest.fn().mockResolvedValue({}),
  },
}));
jest.mock("../models/securityEvent.model", () => ({
  __esModule: true,
  default: { create: jest.fn().mockResolvedValue({}) },
}));
jest.mock("../models/ipBlock.model", () => ({
  __esModule: true,
  default: {
    find: jest.fn().mockResolvedValue([]),
  },
}));
const waitForCollector = () =>
  new Promise<void>((resolve) => setTimeout(resolve, 0));

describe("traffic analytics privacy and IP block controls", () => {
  beforeEach(() => {
    redisValues.clear();
    redisSets.clear();
    jest.clearAllMocks();
  });

  it("normalizes opaque path identifiers and removes all query strings", () => {
    expect(
      normalizeTrafficEndpoint(
        "/api/v1/courses/507f1f77bcf86cd799439011?email=private@example.com&token=secret"
      )
    ).toBe("/api/v1/courses/:id");
  });

  it("canonicalizes public CIDRs and rejects private, protected, and broad ranges", () => {
    expect(parseBlockNetwork("8.8.8.8/24").cidr).toBe("8.8.8.0/24");
    expect(() => parseBlockNetwork("10.0.0.1")).toThrow();
    expect(() => parseBlockNetwork("104.16.0.0/13")).toThrow();
    expect(() => parseBlockNetwork("8.8.0.0/15")).toThrow();
  });

  it("does not allow a block containing the current management IP", () => {
    const network = parseBlockNetwork("8.8.8.0/24");
    expect(() => assertBlockDoesNotIncludeAdmin(network, "8.8.8.22")).toThrow(
      "You cannot block your current management IP or its range"
    );
    expect(() => assertBlockDoesNotIncludeAdmin(network, "unknown")).toThrow();
  });

  it("shares canonical block entries across Redis lookups without raw IP keys", async () => {
    const network = parseBlockNetwork("8.8.8.8/24");
    await addBlockToRedis("block-1", network);

    expect(await findMatchingIPBlock("8.8.8.20")).toBe("block-1");
    expect(await findMatchingIPBlock("8.8.9.20")).toBeNull();
    expect([...redisValues.keys()].some((key) => key.includes("8.8.8.0"))).toBe(
      false
    );
    expect(redisSets.get("super100:ip-block:v1:prefixes:4")).toContain("24");
  });

  it("logs verified client IPs, but ignores forged Cloudflare metadata and query data", async () => {
    const app = express();
    app.use((req, _res, next) => {
      req.verifiedClientIp = "8.8.8.8";
      next();
    });
    app.use(trafficCollector);
    app.get("/api/v1/courses/507f1f77bcf86cd799439011", (_req, res) =>
      res.status(200).send("ok")
    );

    await request(app)
      .get("/api/v1/courses/507f1f77bcf86cd799439011?email=private@example.com")
      .set("CF-IPCountry", "US")
      .set("CF-Ray", "forged-ray")
      .expect(200);
    await waitForCollector();

    const logged = (TrafficLog.create as jest.Mock).mock.calls[0][0];
    expect(logged.ip).toBe("8.8.8.8");
    expect(logged.endpoint).toBe("/api/v1/courses/:id");
    expect(logged.country).toBe("Unknown");
    expect(logged.cfRayId).toBeUndefined();
    expect(JSON.stringify(logged)).not.toContain("private@example.com");
  });

  it("stores page views with attribution but without a raw visitor IP", async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      req.verifiedClientIp = "8.8.8.8";
      next();
    });
    app.post("/pageview", (req, res) => {
      recordPageView(req, req.body ?? {});
      res.sendStatus(202);
    });

    await request(app)
      .post("/pageview")
      .set("User-Agent", "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)")
      .send({
        url: "https://super100.online/plans?utm_source=google&utm_medium=cpc&utm_campaign=launch",
        path: "/plans",
        referrer: "https://www.google.com/search?q=super100",
      })
      .expect(202);
    await waitForCollector();

    const pageView = (TrafficLog.create as jest.Mock).mock.calls
      .map((call) => call[0])
      .find((record) => record.eventType === "pageview");
    expect(pageView).toEqual(
      expect.objectContaining({
        ip: "unknown",
        eventType: "pageview",
        method: "PAGE",
        source: "google",
        sourceCategory: "paid",
        deviceType: "mobile",
        landingPage: "/plans",
        utmCampaign: "launch",
      })
    );
    expect(JSON.stringify(pageView)).not.toContain("8.8.8.8");
  });

  it("detects repeated failed logins using the controller's 400 response", async () => {
    (redis.eval as jest.Mock).mockImplementation(
      async (_script: string, _keyCount: number, key: string) =>
        key.endsWith(":login-failures") ? 10 : 1
    );
    const app = express();
    app.use((req, _res, next) => {
      req.verifiedClientIp = "8.8.8.8";
      next();
    });
    app.use(trafficCollector);
    app.post("/api/v1/login", (_req, res) => res.sendStatus(400));

    await request(app).post("/api/v1/login").expect(400);
    await waitForCollector();
    expect(SecurityEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        eventType: "LOGIN_FAILURE",
        severity: "HIGH",
      })
    );
  });

  it("denies active IP blocks and fails closed when the block index is unavailable", async () => {
    await addBlockToRedis("blocked-record-id", parseBlockNetwork("8.8.8.8"));
    const app = express();
    app.use((req, _res, next) => {
      req.verifiedClientIp = "8.8.8.8";
      next();
    });
    app.use(ipBlockEnforcement);
    app.get("/api/v1/test", (_req, res) => res.sendStatus(200));
    app.use((error: { statusCode?: number }, _req: unknown, res: express.Response, _next: unknown) =>
      res.status(Number(error.statusCode ?? 500)).json({ error: true })
    );

    await request(app).get("/api/v1/test").expect(403);
    await waitForCollector();
    expect(SecurityEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({ eventType: "IP_BLOCKED", statusCode: 403 })
    );

    (redis.smembers as jest.Mock).mockRejectedValueOnce(
      new Error("Redis unavailable")
    );
    await request(app).get("/api/v1/test").expect(503);
  });

  it("rehydrates the block index after Redis reconnects", async () => {
    const find = IPBlock.find as jest.Mock;
    find.mockClear();

    await ensureActiveIPBlocksLoaded();
    const beforeReconnect = find.mock.calls.length;

    const handlers = (
      redis as unknown as { __handlers: Map<string, () => void> }
    ).__handlers;
    handlers.get("close")?.();
    await ensureActiveIPBlocksLoaded();

    expect(find.mock.calls.length).toBeGreaterThan(beforeReconnect);
  });

  it("restricts the traffic console to super admins", () => {
    const app = express();
    app.get("/admin", (req, _res, next) => {
      req.user = { role: "subject_admin" } as typeof req.user;
      next();
    }, requireSuperAdmin, (_req, res) => res.sendStatus(200));
    app.use((error: { statusCode?: number }, _req: unknown, res: express.Response, _next: unknown) =>
      res.status(Number(error.statusCode ?? 500)).json({ error: true })
    );

    return request(app).get("/admin").expect(403);
  });
});
