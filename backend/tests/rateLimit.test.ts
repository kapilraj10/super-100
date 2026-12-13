import { spawn, spawnSync, ChildProcess } from "child_process";
import express from "express";
import Redis from "ioredis";
import net from "net";
import request from "supertest";

const hasRedisServer = spawnSync("redis-server", ["--version"], {
  stdio: "ignore",
}).status === 0;

const describeWithRedis = hasRedisServer ? describe : describe.skip;

describeWithRedis("Redis-backed rate limiting", () => {
  let server: ChildProcess;
  let redis: Redis;
  let port: number;
  let createRateLimiter: typeof import("../utils/rateLimit").createRateLimiter;
  let globalLimiter: typeof import("../utils/rateLimit").globalLimiter;
  let rateLimitDiagnostics: typeof import("../utils/rateLimit").rateLimitDiagnostics;
  let verifiedClientIpMiddleware: typeof import("../utils/proxySecurity").verifiedClientIpMiddleware;
  let createProxyPolicy: typeof import("../utils/proxySecurity").createProxyPolicy;

  const getFreePort = async (): Promise<number> =>
    new Promise((resolve, reject) => {
      const listener = net.createServer();
      listener.once("error", reject);
      listener.listen(0, "127.0.0.1", () => {
        const address = listener.address();
        if (!address || typeof address === "string") {
          listener.close();
          reject(new Error("Could not allocate a local Redis test port"));
          return;
        }
        listener.close((error) =>
          error ? reject(error) : resolve(address.port)
        );
      });
    });

  beforeAll(async () => {
    port = await getFreePort();
    server = spawn(
      "redis-server",
      [
        "--port",
        String(port),
        "--bind",
        "127.0.0.1",
        "--protected-mode",
        "yes",
        "--save",
        "",
        "--appendonly",
        "no",
      ],
      { stdio: "ignore" }
    );

    process.env.REDIS_URL = `redis://127.0.0.1:${port}`;
    process.env.RATE_LIMIT_GLOBAL_MAX = "2";
    process.env.RATE_LIMIT_DIAGNOSTICS = "true";
    jest.resetModules();

    const probe = new Redis(process.env.REDIS_URL, {
      connectTimeout: 1000,
      maxRetriesPerRequest: 1,
    });
    let ready = false;
    for (let attempt = 0; attempt < 30; attempt += 1) {
      try {
        await probe.ping();
        ready = true;
        break;
      } catch {
        await new Promise((resolve) => setTimeout(resolve, 100));
      }
    }
    await probe.quit();
    if (!ready) throw new Error("Local Redis test server did not start");

    ({ createRateLimiter, globalLimiter, rateLimitDiagnostics } = await import("../utils/rateLimit"));
    ({ createProxyPolicy, verifiedClientIpMiddleware } = await import("../utils/proxySecurity"));
    ({ redis } = await import("../utils/redis"));
  });

  afterAll(async () => {
    if (redis) redis.disconnect();
    if (server?.exitCode === null) {
      server.kill("SIGTERM");
      await new Promise<void>((resolve) => {
        const timeout = setTimeout(resolve, 1000);
        server.once("exit", () => {
          clearTimeout(timeout);
          resolve();
        });
      });
    }
  });

  it("shares counters across limiter instances and returns Retry-After on 429", async () => {
    const first = createRateLimiter({
      name: "shared-counter-test",
      max: 2,
      windowMs: 2000,
      keyGenerator: () => "same-client",
    });
    const second = createRateLimiter({
      name: "shared-counter-test",
      max: 2,
      windowMs: 2000,
      keyGenerator: () => "same-client",
    });
    const app = express();
    app.get("/first", first, (_req, res) => res.sendStatus(200));
    app.get("/second", second, (_req, res) => res.sendStatus(200));

    await request(app).get("/first").expect(200);
    await request(app).get("/second").expect(200);
    const limited = await request(app).get("/first").expect(429);
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
  });

  it("expires distributed counters after the configured window", async () => {
    const limiter = createRateLimiter({
      name: "expiration-test",
      max: 1,
      windowMs: 250,
      keyGenerator: () => "same-client",
    });
    const app = express();
    app.get("/", limiter, (_req, res) => res.sendStatus(200));

    await request(app).get("/").expect(200);
    await request(app).get("/").expect(429);
    await new Promise((resolve) => setTimeout(resolve, 350));
    await request(app).get("/").expect(200);
  });

  it("stores an HMAC email key instead of the submitted address", async () => {
    const limiter = createRateLimiter({
      name: "hashed-identifier-test",
      max: 5,
      windowMs: 1000,
    });
    const app = express();
    app.use(express.json());
    app.post("/", limiter, (_req, res) => res.sendStatus(200));

    await request(app)
      .post("/")
      .send({ email: "private-user@example.invalid" })
      .expect(200);
    const keys = await redis.keys(
      "super100:rate-limit:v1:hashed-identifier-test:*"
    );
    expect(keys).toHaveLength(1);
    expect(keys[0]).not.toContain("private-user@example.invalid");
    expect(keys[0]).toMatch(/email:[a-f0-9]{64}$/);
  });

  it("uses the verified socket IP instead of spoofed forwarding headers", async () => {
    const app = express();
    app.use(verifiedClientIpMiddleware);
    app.get("/", globalLimiter, (_req, res) => res.sendStatus(200));

    await request(app)
      .get("/")
      .set("CF-Connecting-IP", "203.0.113.99")
      .set("X-Forwarded-For", "203.0.113.100")
      .expect(200);

    const keys = await redis.keys("super100:rate-limit:v1:global:*");
    expect(keys.some((key) => key.endsWith(":ip:127.0.0.1"))).toBe(true);
    expect(keys.some((key) => key.includes("203.0.113."))).toBe(false);
  });

  it("correlates a shared /me and /cee-rankers quota without logging raw identifiers", async () => {
    await redis.del("super100:rate-limit:v1:global:ip:127.0.0.1");
    const app = express();
    app.use(verifiedClientIpMiddleware, rateLimitDiagnostics);
    app.use("/api/v1", globalLimiter);
    app.get("/api/v1/me", (_req, res) => res.sendStatus(401));
    app.get("/api/v1/cee-rankers", (_req, res) => res.sendStatus(200));
    const log = jest.spyOn(console, "info").mockImplementation(() => undefined);

    try {
      const [me, rankers] = await Promise.all([
        request(app).get("/api/v1/me").expect(401),
        request(app).get("/api/v1/cee-rankers").expect(200),
      ]);
      expect([me, rankers].map((res) => res.headers["ratelimit-remaining"]).sort())
        .toEqual(["0", "1"]);
      const blocked = await request(app)
        .get("/api/v1/me?email=private@example.invalid")
        .set("Authorization", "Bearer PRIVATE_TEST_TOKEN")
        .expect(429);
      expect(blocked.body.code).toBe("RATE_LIMITED");

      const lines = log.mock.calls.map(([line]) => String(line));
      const events = lines.map((line) => JSON.parse(line));
      expect(events).toHaveLength(3);
      expect(new Set(events.map((event) => event.clientIpHash)).size).toBe(1);
      expect(events[2]).toMatchObject({
        event: "rate_limit.request",
        requestId: blocked.headers["x-request-id"],
        route: "/api/v1/me",
        statusCode: 429,
        limiter: "global",
        scope: "ip",
        reason: "quota_exhausted",
        resolvedIpMatchesPeer: true,
        retryAfterSeconds: blocked.headers["retry-after"],
      });
      expect(lines.join("\n")).not.toMatch(/127\.0\.0\.1|private@example\.invalid|PRIVATE_TEST_TOKEN/);
    } finally {
      log.mockRestore();
    }
  });

  const globalIpKey = (ip: string) => `super100:rate-limit:v1:global:ip:${ip}`;

  const appBehindTrustedProxy = () => {
    const app = express();
    const proxy = createProxyPolicy(["127.0.0.1/32"]);
    app.set("trust proxy", false);
    app.use((req, _res, next) => {
      req.verifiedClientIp = proxy.resolveClientIp(
        req.socket.remoteAddress,
        req.get("cf-connecting-ip"),
        req.get("x-forwarded-for")
      );
      next();
    });
    app.use("/api/v1", globalLimiter);
    app.get("/api/v1/cee-rankers", (_req, res) => res.sendStatus(200));
    return request(app);
  };

  it.each([
    ["two IPv4 visitors", "192.0.2.11", "192.0.2.12"],
    ["two IPv6 visitors", "2001:db8::11", "2001:db8::12"],
    ["an IPv4 and an IPv6 visitor", "198.51.100.11", "2001:db8::21"],
  ])("keeps Redis quotas independent for %s", async (_label, first, second) => {
    const api = appBehindTrustedProxy();
    const readAs = (ip: string) => api.get("/api/v1/cee-rankers")
      .set("X-Forwarded-For", ip)
      .set("CF-Connecting-IP", "203.0.113.77");

    await readAs(first).expect(200).expect("RateLimit-Remaining", "1");
    await readAs(second).expect(200).expect("RateLimit-Remaining", "1");
    await readAs(first).expect(200).expect("RateLimit-Remaining", "0");
    await readAs(first).expect(429);
    await readAs(second).expect(200).expect("RateLimit-Remaining", "0");
    expect(await redis.mget(globalIpKey(first), globalIpKey(second), globalIpKey("203.0.113.77")))
      .toEqual(["3", "2", null]);
  });

  it("shares one Redis quota across browsers at the same NAT address", async () => {
    const api = appBehindTrustedProxy();
    const natIp = "198.51.100.87";
    const readAs = (userAgent: string, reportedIp: string) => api.get("/api/v1/cee-rankers")
      .set("User-Agent", userAgent)
      .set("X-Forwarded-For", reportedIp);

    await readAs("Browser A", natIp).expect(200).expect("RateLimit-Remaining", "1");
    await readAs("Browser B", `::ffff:${natIp}`).expect(200).expect("RateLimit-Remaining", "0");
    await readAs("Browser B", natIp).expect(429);
    expect(await redis.get(globalIpKey(natIp))).toBe("3");
  });

  it("fails closed with 503 when Redis is unavailable", async () => {
    const limiter = createRateLimiter({
      name: "outage-test",
      max: 5,
      windowMs: 1000,
    });
    const app = express();
    app.get("/", limiter, (_req, res) => res.sendStatus(200));
    app.use(
      (
        error: { statusCode?: number; message?: string },
        _req: express.Request,
        res: express.Response,
        _next: express.NextFunction
      ) => {
        res.status(error.statusCode ?? 500).json({ message: error.message });
      }
    );
    const redisCall = jest
      .spyOn(redis, "call")
      .mockRejectedValue(new Error("test Redis outage"));

    try {
      await request(app).get("/").expect(503);
    } finally {
      redisCall.mockRestore();
    }
  });
});
