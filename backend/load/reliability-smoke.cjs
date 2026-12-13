/* Exercise the real server entry point with disposable loopback services. */
const childMode = process.argv.includes("--local-api-child");
const net = require("node:net");

if (childMode) {
  const mongo = new URL(process.env.DB_URL);
  const redis = new URL(process.env.REDIS_URL);
  if (mongo.hostname !== "127.0.0.1" || mongo.pathname !== "/super100_reliability_smoke" ||
      redis.hostname !== "127.0.0.1") {
    throw new Error("The reliability fixture requires dedicated loopback services");
  }
  // The production server normally listens on all interfaces. Confine its
  // listener to loopback in this fixture, including in its cluster workers.
  const listen = net.Server.prototype.listen;
  net.Server.prototype.listen = function (port, ...args) {
    if (String(port) === process.env.PORT) {
      return listen.call(this, Number(port), "127.0.0.1", ...args);
    }
    return listen.call(this, port, ...args);
  };
  require("../server.ts");
} else {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}

async function freePort() {
  const server = net.createServer();
  await new Promise((resolve, reject) => server.once("error", reject).listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  return port;
}

async function eventually(check, label, timeout = 20_000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (await check().catch(() => false)) return;
    await new Promise((resolve) => setTimeout(resolve, 150));
  }
  throw new Error(`Timed out waiting for ${label}`);
}

async function stop(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return;
  const { once } = require("node:events");
  const exit = once(child, "exit");
  const timeout = setTimeout(() => child.kill("SIGKILL"), 38_000);
  child.kill("SIGTERM");
  try { await exit; } finally { clearTimeout(timeout); }
}

async function main() {
  const assert = require("node:assert/strict");
  const { fork, spawn } = require("node:child_process");
  const { randomUUID } = require("node:crypto");
  const { mkdtempSync, rmdirSync } = require("node:fs");
  const { tmpdir } = require("node:os");
  const { join, resolve } = require("node:path");
  const { MongoMemoryServer } = require("mongodb-memory-server");
  const mongoose = require("mongoose");
  const Redis = require("ioredis");
  const bcrypt = require("bcryptjs");

  const mongo = await MongoMemoryServer.create({ instance: { ip: "127.0.0.1" } });
  let redisServer;
  let redis;
  let api;
  let fixtureDirectory;
  let occupiedPort;
  let redisPaused = false;
  const recentMessages = [];

  try {
    // A deployment checkout can contain an actual .env. Run the child from an
    // empty working directory so dotenv only sees this fixture's environment.
    fixtureDirectory = mkdtempSync(join(tmpdir(), "super100-reliability-"));
    const redisPort = await freePort();
    const port = await freePort();
    const redisUrl = `redis://127.0.0.1:${redisPort}`;
    const dbUrl = mongo.getUri("super100_reliability_smoke");
    redisServer = spawn("redis-server", ["--bind", "127.0.0.1", "--port", String(redisPort),
      "--save", "", "--appendonly", "no"], { stdio: "ignore" });
    redis = new Redis(redisUrl, { commandTimeout: 750 });
    redis.on("error", () => undefined);
    await eventually(async () => await redis.ping() === "PONG", "local Redis");
    await mongoose.connect(dbUrl);
    const password = "local-fixture-password";
    const hashedPassword = await bcrypt.hash(password, 10);
    const users = Array.from({ length: 101 }, (_, i) => ({
      name: `Fixture ${i}`, email: `reliability-${i}@example.invalid`, password: hashedPassword,
      isVerified: true, role: "user", courses: [],
    }));
    await mongoose.connection.collection("users").insertMany(users);
    await mongoose.disconnect();

    const env = {
      PATH: process.env.PATH,
      TS_NODE_PROJECT: resolve(__dirname, "../tsconfig.json"),
      NODE_ENV: "production", PORT: String(port), DB_URL: dbUrl, REDIS_URL: redisUrl,
      ACCESS_TOKEN: randomUUID(), REFRESH_TOKEN: randomUUID(), ACTIVATION_SECRET: randomUUID(),
      TRUSTED_PROXY_CIDRS: "127.0.0.1/32", WEB_CONCURRENCY: "2",
      MONGO_SERVER_SELECTION_TIMEOUT_MS: "1500",
      R2_CLEANUP_ENABLED: "false", TRAFFIC_GET_SAMPLE_RATE: "0",
      ZOOM_ACCOUNT_ID: "fixture", ZOOM_CLIENT_ID: "fixture", ZOOM_CLIENT_SECRET: "fixture",
      ZOOM_SDK_KEY: "fixture", ZOOM_SDK_SECRET: "fixture",
      R2_ACCOUNT_ID: "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa", R2_ACCESS_KEY_ID: "fixture",
      R2_SECRET_ACCESS_KEY: "fixture", R2_BUCKET_NAME: "fixture",
      R2_ENDPOINT: "https://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa.r2.cloudflarestorage.com",
      API_PUBLIC_URL: `http://127.0.0.1:${port}`,
    };
    const baseUrl = `http://127.0.0.1:${port}`;
    const call = (path, options = {}) => fetch(`${baseUrl}${path}`, {
      ...options,
      signal: AbortSignal.timeout(30_000),
    });
    const healthy = async () => {
      const result = await call("/health/ready");
      await result.text();
      return result.ok;
    };
    const launch = () => {
      api = fork(__filename, ["--local-api-child"], {
        cwd: fixtureDirectory, env, execArgv: ["-r", require.resolve("ts-node/register/transpile-only")], silent: true,
      });
      const capture = (data) => {
        recentMessages.push(data.toString().trim());
        if (recentMessages.length > 10) recentMessages.shift();
      };
      api.stdout.on("data", capture);
      api.stderr.on("data", capture);
    };
    const start = async () => {
      launch();
      await eventually(healthy, "backend readiness");
    };

    occupiedPort = net.createServer();
    await new Promise((resolve, reject) => occupiedPort.once("error", reject).listen(port, "127.0.0.1", resolve));
    launch();
    await eventually(async () => recentMessages.some((line) => /HTTP listener error.*EADDRINUSE/.test(line)) &&
      recentMessages.some((line) => /Worker .* died .*respawning/.test(line)), "worker exit after listener failure");
    await new Promise((resolve) => occupiedPort.close(resolve));
    occupiedPort = undefined;
    await eventually(healthy, "recovery after the port is released");
    console.log("Cluster worker exited on listener failure and recovered after the port was released.");

    const login = async (index, ip) => {
      const response = await call("/api/v1/login", {
        method: "POST",
        headers: { "content-type": "application/json", "x-device-id": `fixture-device-${index}`, "x-forwarded-for": ip },
        body: JSON.stringify({ email: users[index].email, password }),
      });
      return { status: response.status, body: await response.json() };
    };
    let session;
    let secondSession;
    for (const count of [10, 50, 100]) {
      const started = Date.now();
      const results = await Promise.allSettled(Array.from({ length: count }, async (_, index) => {
        const ip = index % 2 ? `192.0.2.${index + 1}` : `2001:db8::${index + 1}`;
        const signedIn = await login(index, ip);
        assert.equal(signedIn.status, 200, "login status");
        assert.ok(signedIn.body.accessToken);
        const headers = { "x-forwarded-for": ip, authorization: `Bearer ${signedIn.body.accessToken}` };
        const reads = await Promise.all(["/me", "/cee-rankers", "/me", "/cee-rankers"].map(async (path) => {
          const response = await call(`/api/v1${path}`, { headers });
          await response.text();
          assert.equal(response.status, 200, `${path} status`);
          return response.status;
        }));
        return { reads, headers };
      }));
      const failed = results.filter((result) => result.status === "rejected");
      assert.equal(failed.length, 0, `failed ${count}-user journeys: ${failed[0]?.reason}`);
      session = results[0].value.headers;
      secondSession = results[1].value.headers;
      console.log(JSON.stringify({ users: count, logins: count, me: count * 2, rankers: count * 2, elapsedMs: Date.now() - started }));
    }

    const bucket = (ip) => `super100:rate-limit:v1:global:ip:${ip}`;
    assert.equal(await redis.get(bucket("2001:db8::1")), "15");
    assert.equal(await redis.get(bucket("192.0.2.2")), "15");
    const natIp = "203.0.113.15";
    for (const headers of [session, secondSession]) {
      const response = await call("/api/v1/cee-rankers", { headers: { ...headers, "x-forwarded-for": natIp } });
      await response.text();
      assert.equal(response.status, 200);
    }
    assert.equal(await redis.get(bucket(natIp)), "2");

    redisServer.kill("SIGSTOP");
    redisPaused = true;
    const rejected = await call("/api/v1/me", { headers: session });
    await rejected.text();
    assert.equal(rejected.status, 503);
    assert.equal((await call("/health/live")).status, 200);
    redisServer.kill("SIGCONT");
    redisPaused = false;
    await eventually(healthy, "Redis recovery");

    await mongo.stop({ doCleanup: false });
    await eventually(async () => !await healthy(), "MongoDB unavailability");
    const offlineLogin = await login(100, "203.0.113.100");
    assert.equal(offlineLogin.status, 503);
    assert.equal((await call("/health/live")).status, 200);
    await mongo.start(true);
    await eventually(healthy, "MongoDB recovery");
    assert.equal((await login(100, "203.0.113.100")).status, 200);

    const hitsBeforeRestart = Number(await redis.get(bucket("2001:db8::1")));
    await stop(api);
    await start();
    const recovered = await call("/api/v1/me", { headers: session });
    await recovered.text();
    assert.equal(recovered.status, 200);
    assert.equal(Number(await redis.get(bucket("2001:db8::1"))), hitsBeforeRestart + 1);
    console.log("IPv4/IPv6 keys, shared IP accounting, Redis outage, MongoDB outage, and clustered backend restart passed.");
  } catch (error) {
    if (recentMessages.length) console.error(recentMessages.join("\n"));
    throw error;
  } finally {
    if (occupiedPort) await new Promise((resolve) => occupiedPort.close(resolve));
    if (redisPaused) redisServer.kill("SIGCONT");
    await stop(api);
    redis?.disconnect();
    await stop(redisServer);
    await mongoose.disconnect();
    await mongo.stop();
    if (fixtureDirectory) rmdirSync(fixtureDirectory);
  }
}
