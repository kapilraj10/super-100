const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { resolve } = require("node:path");
const { test } = require("node:test");
const ts = require("typescript");

function loadTypeScript(file, mockImport, localFetch) {
  const filename = resolve(__dirname, "..", file);
  const { outputText } = ts.transpileModule(readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
    fileName: filename,
  });
  const module = { exports: {} };
  new Function("require", "module", "exports", "fetch", outputText)(
    mockImport, module, module.exports, localFetch,
  );
  return module.exports;
}

const firstSession = { accessToken: "fixture-access", refreshToken: "fixture-refresh", user: { _id: "first" } };
const secondSession = { accessToken: "replacement-access", refreshToken: "replacement-refresh", user: { _id: "second" } };
const json = (status, data, headers) => Response.json(data, { status, headers });

async function fixture(localFetch) {
  const data = new Map();
  const asyncStorage = {
    getItem: async (key) => data.get(key) ?? null,
    setItem: async (key, value) => { data.set(key, value); },
    multiGet: async (keys) => keys.map((key) => [key, data.get(key) ?? null]),
    multiSet: async (pairs) => { for (const [key, value] of pairs) data.set(key, value); },
    multiRemove: async (keys) => { for (const key of keys) data.delete(key); },
  };
  const storage = loadTypeScript("utils/storage.ts", (name) => {
    assert.equal(name, "@react-native-async-storage/async-storage");
    return asyncStorage;
  });
  const api = loadTypeScript("utils/api.ts", (name) => {
    assert.equal(name, "@utils/storage");
    return storage;
  }, localFetch);
  await storage.saveAuthSession(firstSession);
  return { api, storage };
}

for (const failure of [429, 503, "network"]) {
  test(`retains a stored session when refresh fails temporarily (${failure})`, async () => {
    const called = [];
    const { api, storage } = await fixture(async (url) => {
      const path = new URL(url).pathname;
      called.push(path);
      if (path.endsWith("/me")) return json(401, { success: false });
      if (failure === "network") throw new TypeError("fetch failed");
      return json(failure, { success: false }, { "Retry-After": "15" });
    });

    await assert.rejects(api.fetchCurrentUserOnce(), (error) => {
      if (failure === "network") return error instanceof api.ApiNetworkError;
      return error.status === failure && error.retryAt > Date.now();
    });
    assert.deepEqual(await storage.getAuthSession(), firstSession);
    assert.deepEqual(called.map((path) => path.split("/").at(-1)), ["me", "refreshtoken"]);
  });
}

test("a rejected refresh drops the rejected local session", async () => {
  const { api, storage } = await fixture(async () => json(401, { success: false }));
  assert.equal(await api.fetchCurrentUserOnce(), null);
  assert.equal(await storage.getAuthSession(), null);
});

test("a stale refresh cannot overwrite or delete a replacement session", async () => {
  let respond;
  let signalStarted;
  const started = new Promise((resolve) => { signalStarted = resolve; });
  const { api, storage } = await fixture(async (url) => {
    if (url.endsWith("/me")) return json(401, { success: false });
    return new Promise((resolve) => { respond = resolve; signalStarted(); });
  });
  const restoring = api.fetchCurrentUserOnce();
  await started;
  await storage.saveAuthSession(secondSession);
  respond(json(200, { success: true, ...firstSession, refreshToken: "rotated" }));
  await restoring;
  await storage.clearAuthSession(firstSession.refreshToken);
  assert.deepEqual(await storage.getAuthSession(), secondSession);
});

test("concurrent rankers loads share an in-flight request", async () => {
  let calls = 0;
  const { api } = await fixture(async () => {
    calls++;
    return json(200, { success: true, years: [2082], rankers: [] });
  });
  const first = api.fetchCeeRankers();
  assert.equal(first, api.fetchCeeRankers());
  assert.deepEqual(await first, { years: [2082], rankers: [] });
  assert.equal(calls, 1);
});
