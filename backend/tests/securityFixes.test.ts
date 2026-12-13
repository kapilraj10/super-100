import request from "supertest";
import jwt from "jsonwebtoken";
import axios from "axios";
import { createHash } from "crypto";
import { fakeRedis, redisStore, startDb, stopDb, tokenFor } from "./helpers";

jest.mock("../utils/redis", () => ({ redis: require("./helpers").fakeRedis }));
jest.mock("node-cron", () => ({ schedule: () => ({ stop: () => undefined }) }));
jest.mock("../utils/push", () => ({
  isExpoPushToken: () => false,
  sendPushToUser: async () => undefined,
  sendPushToUsers: async () => undefined,
}));
jest.mock("../utils/sendMail", () => ({
  __esModule: true,
  default: async () => undefined,
}));
jest.mock("axios", () => ({
  __esModule: true,
  default: { post: jest.fn() },
}));

import { app } from "../app";
import userModel from "../models/user.model";
import CourseModel from "../models/course.model";
import PaymentIntentModel from "../models/paymentIntent.model";
import PaymentModel from "../models/payment.model";
import AttemptModel from "../models/attempt.model";
import QuizModel from "../models/quiz.model";
import OrderModel from "../models/order.Model";
import SubscriptionModel from "../models/subscription.model";
import {
  consumeActivationToken,
  createActivationToken,
  matchesActivationCode,
  verifyActivationToken,
} from "../utils/auth.helper";
import { createCsrfToken } from "../middleware/csrf";
import {
  ACCESS_TOKEN_TTL_SECONDS,
  newTokenId,
  signRefreshToken,
  hashTokenId,
  TOKEN_AUDIENCE,
  TOKEN_ISSUER,
  verifyAccessToken,
  verifyRefreshToken,
} from "../utils/token";
import {
  REFRESH_CONCURRENCY_GRACE_MS,
  userCacheKey,
  userSessionKey,
} from "../utils/session";
import { authorizeVideoPlayback } from "../services/course.service";
import { verifyAndConsumeKhaltiIntent } from "../services/paymentIntent.service";
import { reconcileKhaltiRefunds } from "../services/khaltiRefund.service";

const api = () => request(app);
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });
const expiredAccessTokenFor = (
  userId: string,
  sessionId: string,
  family: string,
  expiredBySeconds = 0
) => {
  const issuedAt =
    Math.floor(Date.now() / 1000) -
    ACCESS_TOKEN_TTL_SECONDS -
    expiredBySeconds;
  return jwt.sign(
    { id: userId, sessionId, family, iat: issuedAt },
    process.env.ACCESS_TOKEN as string,
    {
      algorithm: "HS256",
      issuer: TOKEN_ISSUER,
      audience: TOKEN_AUDIENCE,
      expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    }
  );
};

describe("deployment readiness", () => {
  it("reports ready only when MongoDB and Redis are available", async () => {
    const response = await api().get("/health/ready");

    expect(response.status).toBe(200);
  });

  it("returns unavailable when the Redis readiness check fails", async () => {
    const ping = jest
      .spyOn(fakeRedis, "ping")
      .mockRejectedValueOnce(new Error("redis unavailable"));

    try {
      const response = await api().get("/health/ready");

      expect(response.status).toBe(503);
    } finally {
      ping.mockRestore();
    }
  });
});

describe("request failure isolation", () => {
  it("returns 503 when the authenticated profile lookup throws", async () => {
    const user = await userModel.create({
      name: "Profile failure fixture", email: "profile-failure@example.invalid", password: "secret123",
    });
    const token = await tokenFor(user);
    const original = fakeRedis.get;
    const cache = jest.spyOn(fakeRedis, "get").mockImplementation((key) =>
      key === String(user._id) ? Promise.resolve("{") : original(key)
    );
    try {
      await api().get("/api/v1/me").set(auth(token)).expect(503);
      await api().get("/health/live").expect(200);
    } finally {
      cache.mockRestore();
    }
  });

  it("does not log the body of a malformed login request", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await api().post("/api/v1/login").type("json").send('{"password":"private-test-value"').expect(400);
      expect(log).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});

const makeUser = (email: string, extra: object = {}) =>
  userModel.create({
    name: email,
    email,
    password: "secret123",
    role: "user",
    isVerified: true,
    ...extra,
  });

const makeCourse = (extra: object = {}) =>
  CourseModel.create({
    name: "Batch",
    description: "D",
    categories: "Science",
    price: 100,
    tags: "test",
    level: "advanced",
    demoUrl: "demo-video",
    courseData: [],
    ...extra,
  });

const makeQuiz = (extra: object = {}) =>
  QuizModel.create({
    title: "Access test",
    description: "Test",
    category: "Bio",
    questions: [
      {
        questionText: "Question?",
        options: ["A", "B"],
        correctIndex: 0,
        marks: 1,
      },
    ],
    ...extra,
  });

describe("admin payment pagination", () => {
  it("returns ten payments per page and clamps pages past the end", async () => {
    const admin = await makeUser("payment-pagination@test.io", {
      role: "admin",
    });
    const course = await makeCourse();
    const token = await tokenFor(admin);
    const prefix = `PAGE-${newTokenId()}`;

    await PaymentModel.insertMany(
      Array.from({ length: 12 }, (_, index) => ({
        userId: String(admin._id),
        type: "COURSE",
        courseId: String(course._id),
        methodId: String(admin._id),
        amount: 100,
        transactionCode: `${prefix}-${index}`,
      }))
    );

    const firstPage = await api()
      .get(`/api/v1/admin/get-payments?q=${prefix}&page=1`)
      .set(auth(token))
      .expect(200);
    const secondPage = await api()
      .get(`/api/v1/admin/get-payments?q=${prefix}&page=2`)
      .set(auth(token))
      .expect(200);
    const pastEndPage = await api()
      .get(`/api/v1/admin/get-payments?q=${prefix}&page=99`)
      .set(auth(token))
      .expect(200);

    expect(firstPage.body.payments).toHaveLength(10);
    expect(firstPage.body.pagination).toEqual({
      page: 1,
      pageSize: 10,
      total: 12,
      totalPages: 2,
    });
    expect(secondPage.body.payments).toHaveLength(2);
    expect(pastEndPage.body.pagination.page).toBe(2);
    expect(
      firstPage.body.payments.some((payment: any) =>
        secondPage.body.payments.some(
          (other: any) => other._id === payment._id
        )
      )
    ).toBe(false);
  });
});

beforeAll(async () => {
  await startDb();
  await PaymentIntentModel.init();
}, 120000);

afterAll(async () => {
  await stopDb();
});

beforeEach(() => {
  redisStore.clear();
  (axios.post as jest.Mock).mockReset();
  (axios.post as jest.Mock).mockResolvedValue({
    data: { otp: "otp", playbackInfo: "playback" },
  });
  expect(fakeRedis).toBeDefined();
});

describe("mobile and browser authentication CSRF boundaries", () => {
  it("does not emit wildcard CORS headers for requests without an Origin", async () => {
    const response = await api().get("/").expect(200);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rejects unauthorized origins before serving API responses", async () => {
    const response = await api()
      .get("/api/v1/csrf-token")
      .set("Origin", "https://attacker.invalid");

    expect(response.status).toBe(500);
    expect(response.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it.each([
    "https://super100.online",
    "https://www.super100.online",
    "https://super100cee.com",
    "https://www.super100cee.com",
  ])("serves CSRF tokens with credentialed CORS for %s", async (origin) => {
    const response = await api()
      .get("/api/v1/csrf-token")
      .set("Origin", origin)
      .expect(200);

    expect(response.headers["access-control-allow-origin"]).toBe(origin);
    expect(response.headers["access-control-allow-credentials"]).toBe("true");
    expect(response.body.csrfToken).toBeTruthy();

    await api()
      .options("/api/v1/login")
      .set("Origin", origin)
      .set("Access-Control-Request-Method", "POST")
      .set("Access-Control-Request-Headers", "content-type,x-csrf-token")
      .expect(204)
      .expect("Access-Control-Allow-Origin", origin)
      .expect("Access-Control-Allow-Credentials", "true");
  });

  it("allows mobile login without Origin when no web-auth cookies are sent", async () => {
    const user = await makeUser("mobile-login-no-cookie@test.io");

    const response = await api()
      .post("/api/v1/login")
      .set("x-device-id", "mobile-login-device")
      .send({ email: user.email, password: "secret123" })
      .expect(200);

    expect(response.body.accessToken).toBeTruthy();
    expect(response.body.refreshToken).toBeTruthy();
  });

  it("rejects stale auth cookies on a native-style login without Origin", async () => {
    const user = await makeUser("mobile-login-stale-cookie@test.io");

    await api()
      .post("/api/v1/login")
      .set(
        "Cookie",
        "access_token=stale-web-access; refresh_token=stale-web-refresh"
      )
      .set("x-device-id", "mobile-login-device")
      .send({ email: user.email, password: "secret123" })
      .expect(403)
      .expect(({ body }) =>
        expect(body.code).toBe("CSRF_ORIGIN_REQUIRED")
      );
  });

  it.each([
    "https://super100.online",
    "https://www.super100.online",
    "https://super100cee.com",
    "https://www.super100cee.com",
  ])(
    "allows browser login without exposing the refresh token for %s",
    async (origin) => {
      const user = await makeUser(
        `web-login-${origin.replace("https://", "")}@test.io`
      );

      const response = await api()
        .post("/api/v1/login")
        .set("Origin", origin)
        .send({ email: user.email, password: "secret123" })
        .expect(200);

      expect(response.body.accessToken).toBeTruthy();
      expect(response.body.refreshToken).toBeUndefined();
      expect(response.headers["set-cookie"]).toEqual(
        expect.arrayContaining([expect.stringContaining("refresh_token=")])
      );
      expect(
        response.headers["set-cookie"].every(
          (cookie: string) => !/;\s*Domain=/i.test(cookie)
        )
      ).toBe(true);
    }
  );

  it("allows browser refresh with valid Origin and CSRF cookie/header", async () => {
    const user = await makeUser("web-refresh-csrf@test.io");
    const accessToken = await tokenFor(user);
    const { id, sessionId, family } = verifyAccessToken(accessToken);
    const userId = String(id);
    const refreshJti = newTokenId();
    const sessionKey = userSessionKey(userId, String(sessionId));
    const session = JSON.parse(redisStore.get(sessionKey) as string);
    session.refreshJtiHash = hashTokenId(refreshJti);
    redisStore.set(sessionKey, JSON.stringify(session));
    const refreshToken = signRefreshToken(
      userId,
      String(sessionId),
      String(family),
      refreshJti
    );
    const csrfToken = createCsrfToken();

    const response = await api()
      .post("/api/v1/refreshtoken")
      .set("Origin", "https://super100cee.com")
      .set(
        "Cookie",
        `refresh_token=${refreshToken}; csrf_token=${csrfToken}; device_id=${session.deviceId}`
      )
      .set("X-CSRF-Token", csrfToken)
      .expect(200);

    expect(response.body.accessToken).toBeTruthy();
    expect(response.body.refreshToken).toBeUndefined();
    expect(response.headers["set-cookie"]).toEqual(
      expect.arrayContaining([expect.stringContaining("refresh_token=")])
    );
  });

  it("allows native refresh with a Bearer token despite stale auth cookies", async () => {
    const user = await makeUser("mobile-refresh-stale-cookie@test.io");
    const accessToken = await tokenFor(user);
    const { id, sessionId, family } = verifyAccessToken(accessToken);
    const userId = String(id);
    const refreshJti = newTokenId();
    const sessionKey = userSessionKey(userId, String(sessionId));
    const session = JSON.parse(redisStore.get(sessionKey) as string);
    session.refreshJtiHash = hashTokenId(refreshJti);
    redisStore.set(sessionKey, JSON.stringify(session));
    const refreshToken = signRefreshToken(
      userId,
      String(sessionId),
      String(family),
      refreshJti
    );

    const response = await api()
      .post("/api/v1/refreshtoken")
      .set(auth(refreshToken))
      .set("x-device-id", session.deviceId)
      .set(
        "Cookie",
        `access_token=stale-web-access; refresh_token=${refreshToken}; csrf_token=stale-csrf`
      )
      .expect(200);

    expect(response.body.accessToken).toBeTruthy();
    expect(response.body.refreshToken).not.toBe(refreshToken);
    expect(redisStore.has(sessionKey)).toBe(true);
  });

  it.each([
    "https://super100.online",
    "https://www.super100.online",
    "https://super100cee.com",
    "https://www.super100cee.com",
  ])(
    "allows browser logout with valid Origin and CSRF for %s",
    async (origin) => {
      const user = await makeUser(
        `web-cookie-logout-${origin.replace("https://", "")}@test.io`
      );
      const accessToken = await tokenFor(user);
      const { id, sessionId } = verifyAccessToken(accessToken);
      const sessionKey = userSessionKey(String(id), String(sessionId));
      const csrfToken = createCsrfToken();

      await api()
        .post("/api/v1/logout")
        .set("Origin", origin)
        .set("Cookie", `access_token=${accessToken}; csrf_token=${csrfToken}`)
        .set("X-CSRF-Token", csrfToken)
        .expect(200);

      expect(redisStore.has(sessionKey)).toBe(false);
    }
  );
});

describe("playback preferences", () => {
  it("requires authentication and returns defaults for an existing account", async () => {
    await api().get("/api/v1/playback-preferences").expect(401);

    const user = await makeUser(`playback-default-${newTokenId()}@test.io`);
    const response = await api()
      .get("/api/v1/playback-preferences")
      .set(auth(await tokenFor(user)))
      .expect(200);

    expect(response.body.configured).toBe(false);
    expect(response.body.playbackPreferences).toEqual({
      playbackRate: 1,
      preferredQuality: "auto",
      syncAcrossDevices: true,
    });
  });

  it("persists supported preferences and rejects unsupported values", async () => {
    const user = await makeUser(`playback-save-${newTokenId()}@test.io`);
    const token = await tokenFor(user);

    const updated = await api()
      .put("/api/v1/playback-preferences")
      .set(auth(token))
      .send({
        playbackRate: 1.75,
        preferredQuality: "720p",
        syncAcrossDevices: true,
      })
      .expect(200);
    expect(updated.body.playbackPreferences).toMatchObject({
      playbackRate: 1.75,
      preferredQuality: "720p",
      syncAcrossDevices: true,
    });

    const response = await api()
      .get("/api/v1/playback-preferences")
      .set(auth(token))
      .expect(200);

    expect(response.body.configured).toBe(true);
    expect(response.body.playbackPreferences).toMatchObject({
      playbackRate: 1.75,
      preferredQuality: "720p",
      syncAcrossDevices: true,
    });

    await api()
      .put("/api/v1/playback-preferences")
      .set(auth(token))
      .send({ playbackRate: 4 })
      .expect(400);
  });
});

describe("H1 logout session revocation", () => {
  it("rejects malformed, forged, and expired JWTs on authenticated routes", async () => {
    const user = await makeUser("h1-jwt-validation@test.io");
    const userId = String(user._id);
    const token = await tokenFor(user);
    const { sessionId, family } = verifyAccessToken(token);
    const forged = jwt.sign(
      { id: userId, sessionId, family },
      "wrong-secret",
      {
        algorithm: "HS256",
        issuer: TOKEN_ISSUER,
        audience: TOKEN_AUDIENCE,
        expiresIn: "5m",
      }
    );
    const expired = jwt.sign(
      { id: userId, sessionId, family },
      process.env.ACCESS_TOKEN as string,
      {
        algorithm: "HS256",
        issuer: TOKEN_ISSUER,
        audience: TOKEN_AUDIENCE,
        expiresIn: -1,
      }
    );
    const wrongIssuer = jwt.sign(
      { id: userId, sessionId, family },
      process.env.ACCESS_TOKEN as string,
      {
        algorithm: "HS256",
        issuer: "wrong-issuer",
        audience: TOKEN_AUDIENCE,
        expiresIn: "5m",
      }
    );
    const wrongAudience = jwt.sign(
      { id: userId, sessionId, family },
      process.env.ACCESS_TOKEN as string,
      {
        algorithm: "HS256",
        issuer: TOKEN_ISSUER,
        audience: "wrong-audience",
        expiresIn: "5m",
      }
    );

    await api().get("/api/v1/me").set(auth("not-a-jwt")).expect(401);
    await api().get("/api/v1/me").set(auth(forged)).expect(401);
    await api().get("/api/v1/me").set(auth(expired)).expect(401);
    await api().get("/api/v1/me").set(auth(wrongIssuer)).expect(401);
    await api().get("/api/v1/me").set(auth(wrongAudience)).expect(401);
  });

  it("refreshes a browser session on the first protected request after ten minutes away", async () => {
    const user = await makeUser("me-cookie-refresh@test.io");
    const userId = String(user._id);
    const accessToken = await tokenFor(user);
    const { sessionId, family } = verifyAccessToken(accessToken);
    const refreshJti = newTokenId();
    const sessionKey = userSessionKey(userId, String(sessionId));
    const session = JSON.parse(redisStore.get(sessionKey) as string);
    session.refreshJtiHash = hashTokenId(refreshJti);
    redisStore.set(sessionKey, JSON.stringify(session));

    const refreshToken = signRefreshToken(
      userId,
      String(sessionId),
      String(family),
      refreshJti
    );
    const expiredAccessToken = expiredAccessTokenFor(
      userId,
      String(sessionId),
      String(family),
      10 * 60
    );
    expect(() => verifyAccessToken(expiredAccessToken)).toThrow();

    await api()
      .get("/api/v1/me")
      .set("Cookie", `access_token=${accessToken}`)
      .expect(200);

    const refreshed = await api()
      .get("/api/v1/me")
      .set(
        "Cookie",
        `refresh_token=${refreshToken}; device_id=${session.deviceId}`
      )
      .expect(200);

    const cookies = refreshed.headers["set-cookie"] as string[];
    expect(
      cookies.some((cookie) => cookie.startsWith("access_token="))
    ).toBe(true);
    expect(
      cookies.some((cookie) => cookie.startsWith("refresh_token="))
    ).toBe(true);
    expect(
      JSON.parse(redisStore.get(sessionKey) as string).refreshJtiHash
    ).not.toBe(hashTokenId(refreshJti));
  });

  it("does not revoke a session from a forged token and revokes it for a verified token", async () => {
    const user = await makeUser("h1@test.io");
    const userId = String(user._id);
    const token = await tokenFor(user);
    const { sessionId, family } = verifyAccessToken(token);
    const sessionKey = userSessionKey(userId, String(sessionId));

    const forged = jwt.sign(
      { id: userId, sessionId, family, jti: newTokenId() },
      "wrong-secret",
      {
        algorithm: "HS256",
        issuer: TOKEN_ISSUER,
        audience: TOKEN_AUDIENCE,
        expiresIn: "5m",
      }
    );

    await api().get("/api/v1/logout").set(auth(forged)).expect(405);
    expect(redisStore.has(sessionKey)).toBe(true);

    await api().post("/api/v1/logout").set(auth(forged)).expect(200);
    expect(redisStore.has(sessionKey)).toBe(true);

    await api()
      .post("/api/v1/logout")
      .set("Cookie", `access_token=${token}`)
      .expect(403);
    expect(redisStore.has(sessionKey)).toBe(true);

    await api().post("/api/v1/logout").set(auth(token)).expect(200);
    expect(redisStore.has(sessionKey)).toBe(false);
    expect(redisStore.has(userCacheKey(userId))).toBe(false);
    await api().post("/api/v1/logout").set(auth(token)).expect(200);
  });
});

describe("H4 refresh token rotation", () => {
  it("rejects refresh token rotation through the legacy GET method", async () => {
    await api()
      .get("/api/v1/refreshtoken")
      .expect("Allow", "POST")
      .expect(405);
  });

  it("rotates the refresh token and revokes the family on reuse", async () => {
    const user = await makeUser("h4@test.io");
    const userId = String(user._id);
    const token = await tokenFor(user);
    const { sessionId, family } = verifyAccessToken(token);
    const jti = newTokenId();
    redisStore.set(
      userSessionKey(userId, String(sessionId)),
      JSON.stringify({
        userId,
        sessionId,
        tokenFamily: family,
        refreshJtiHash: hashTokenId(jti),
        deviceId: "test",
        ipAddress: "",
        userAgent: "test",
        createdAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
      })
    );
    const refreshToken = signRefreshToken(
      userId,
      String(sessionId),
      String(family),
      jti
    );
    const first = await api()
      .post("/api/v1/refreshtoken")
      .set(auth(refreshToken))
      .expect(200);
    expect(first.body.refreshToken).not.toBe(refreshToken);

    await api()
      .post("/api/v1/refreshtoken")
      .set(auth(first.body.refreshToken))
      .expect(200);

    await api().post("/api/v1/refreshtoken").set(auth(refreshToken)).expect(401);
    expect(redisStore.has(userSessionKey(userId, String(sessionId)))).toBe(false);
    expect(redisStore.has(userCacheKey(userId))).toBe(false);
  });

  it("rejects expired refresh JWTs without revoking a live session", async () => {
    const user = await makeUser("h4-expired-refresh@test.io");
    const userId = String(user._id);
    const accessToken = await tokenFor(user);
    const { sessionId, family } = verifyAccessToken(accessToken);
    const jti = newTokenId();
    const sessionKey = userSessionKey(userId, String(sessionId));
    const session = JSON.parse(redisStore.get(sessionKey) as string);
    session.tokenFamily = family;
    session.refreshJtiHash = hashTokenId(jti);
    redisStore.set(sessionKey, JSON.stringify(session));
    const expiredRefreshToken = jwt.sign(
      { id: userId, sessionId, family, jti },
      process.env.REFRESH_TOKEN as string,
      {
        algorithm: "HS256",
        issuer: TOKEN_ISSUER,
        audience: TOKEN_AUDIENCE,
        expiresIn: -1,
      }
    );

    await api()
      .post("/api/v1/refreshtoken")
      .set(auth(expiredRefreshToken))
      .expect(401);
    expect(redisStore.has(sessionKey)).toBe(true);
  });

  it("rejects a refresh request when its Redis session has expired", async () => {
    const user = await makeUser("h4-expired-session@test.io");
    const accessToken = await tokenFor(user);
    const { id, sessionId, family } = verifyAccessToken(accessToken);
    const jti = newTokenId();
    const sessionKey = userSessionKey(String(id), String(sessionId));
    const session = JSON.parse(redisStore.get(sessionKey) as string);
    session.tokenFamily = family;
    session.refreshJtiHash = hashTokenId(jti);
    redisStore.set(sessionKey, JSON.stringify(session));
    const refreshToken = signRefreshToken(
      String(id),
      String(sessionId),
      String(family),
      jti
    );

    redisStore.delete(sessionKey);

    await api().get("/api/v1/me").set(auth(accessToken)).expect(401);
    await api()
      .post("/api/v1/refreshtoken")
      .set(auth(refreshToken))
      .expect(401);
  });

  it("preserves browser cookies during a Redis outage and refreshes on retry", async () => {
    const user = await makeUser("h4-redis-outage@test.io");
    const accessToken = await tokenFor(user);
    const { id, sessionId, family } = verifyAccessToken(accessToken);
    const userId = String(id);
    const refreshJti = newTokenId();
    const sessionKey = userSessionKey(userId, String(sessionId));
    const session = JSON.parse(redisStore.get(sessionKey) as string);
    session.refreshJtiHash = hashTokenId(refreshJti);
    redisStore.set(sessionKey, JSON.stringify(session));
    const refreshToken = signRefreshToken(
      userId,
      String(sessionId),
      String(family),
      refreshJti
    );
    const cookie = `refresh_token=${refreshToken}; device_id=${session.deviceId}`;
    const redisGet = jest
      .spyOn(fakeRedis, "get")
      .mockRejectedValueOnce(new Error("temporary Redis outage"));

    try {
      const unavailable = await api()
        .get("/api/v1/me")
        .set("Cookie", cookie)
        .expect(503);
      const setCookies: string[] = unavailable.headers["set-cookie"] ?? [];
      expect(
        setCookies.some(
          (value) =>
            /^access_token=;/.test(value) || /^refresh_token=;/.test(value)
        )
      ).toBe(false);
    } finally {
      redisGet.mockRestore();
    }

    await api().get("/api/v1/me").set("Cookie", cookie).expect(200);
    expect(redisStore.has(sessionKey)).toBe(true);
  });

  it("does not revoke a session when concurrent cookie requests refresh together", async () => {
    const user = await makeUser("h4-cookie-race@test.io");
    const userId = String(user._id);
    const accessToken = await tokenFor(user);
    const { sessionId, family } = verifyAccessToken(accessToken);
    const refreshJti = newTokenId();
    const sessionKey = userSessionKey(userId, String(sessionId));
    const session = JSON.parse(redisStore.get(sessionKey) as string);
    session.deviceId = "browser-device";
    session.tokenFamily = family;
    session.refreshJtiHash = hashTokenId(refreshJti);
    redisStore.set(sessionKey, JSON.stringify(session));

    const refreshToken = signRefreshToken(
      userId,
      String(sessionId),
      String(family),
      refreshJti
    );
    const cookie = `refresh_token=${refreshToken}; device_id=browser-device`;

    const responses = await Promise.all([
      api().get("/api/v1/me").set("Cookie", cookie),
      api().get("/api/v1/me").set("Cookie", cookie),
    ]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(redisStore.has(sessionKey)).toBe(true);
    const replacementTokens = responses.map((response) => {
      const cookies = response.headers["set-cookie"] as string[];
      const refreshCookie = cookies.find((value) =>
        value.startsWith("refresh_token=")
      );
      return refreshCookie?.split(";")[0].slice("refresh_token=".length);
    });
    expect(replacementTokens.every(Boolean)).toBe(true);
    const replacementJtis = replacementTokens.map((token) =>
      verifyRefreshToken(String(token)).jti
    );
    expect(replacementJtis[0]).toBe(replacementJtis[1]);
  });

  it("allows concurrent refreshes from the same device without revoking the family", async () => {
    const user = await makeUser("h4-race@test.io");
    const userId = String(user._id);
    const accessToken = await tokenFor(user);
    const { sessionId, family } = verifyAccessToken(accessToken);
    const jti = newTokenId();
    redisStore.set(
      userSessionKey(userId, String(sessionId)),
      JSON.stringify({
        userId,
        sessionId,
        tokenFamily: family,
        refreshJtiHash: hashTokenId(jti),
        deviceId: "test",
        ipAddress: "",
        userAgent: "test",
        createdAt: new Date().toISOString(),
        lastActiveAt: new Date().toISOString(),
      })
    );
    const refreshToken = signRefreshToken(userId, String(sessionId), String(family), jti);

    const responses = await Promise.all([
      api()
        .post("/api/v1/refreshtoken")
        .set(auth(refreshToken))
        .set("x-device-id", "test"),
      api()
        .post("/api/v1/refreshtoken")
        .set(auth(refreshToken))
        .set("x-device-id", "test"),
    ]);

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    const rotatedJtis = responses.map((response) =>
      verifyRefreshToken(response.body.refreshToken).jti
    );
    expect(rotatedJtis[0]).toBe(rotatedJtis[1]);
    expect(
      JSON.parse(redisStore.get(userSessionKey(userId, String(sessionId))) as string)
        .refreshJtiHash
    ).toBe(hashTokenId(String(rotatedJtis[0])));
  });

  it("still revokes a reused refresh token outside the grace window", async () => {
    const user = await makeUser("h4-expired-grace@test.io");
    const userId = String(user._id);
    const accessToken = await tokenFor(user);
    const { sessionId, family } = verifyAccessToken(accessToken);
    const jti = newTokenId();
    const sessionKey = userSessionKey(userId, String(sessionId));
    const session = JSON.parse(redisStore.get(sessionKey) as string);
    session.tokenFamily = family;
    session.refreshJtiHash = hashTokenId(jti);
    session.deviceId = "test-device";
    redisStore.set(sessionKey, JSON.stringify(session));
    const refreshToken = signRefreshToken(
      userId,
      String(sessionId),
      String(family),
      jti
    );

    await api()
      .post("/api/v1/refreshtoken")
      .set(auth(refreshToken))
      .set("x-device-id", "test-device")
      .expect(200);
    const rotatedSession = JSON.parse(redisStore.get(sessionKey) as string);
    rotatedSession.refreshRotatedAtMs =
      Date.now() - REFRESH_CONCURRENCY_GRACE_MS - 1;
    redisStore.set(sessionKey, JSON.stringify(rotatedSession));

    await api()
      .post("/api/v1/refreshtoken")
      .set(auth(refreshToken))
      .set("x-device-id", "test-device")
      .expect(401);
    expect(redisStore.has(sessionKey)).toBe(false);
  });

  it("revokes a concurrent replay from a different device", async () => {
    const user = await makeUser("h4-device-mismatch@test.io");
    const userId = String(user._id);
    const accessToken = await tokenFor(user);
    const { sessionId, family } = verifyAccessToken(accessToken);
    const jti = newTokenId();
    const sessionKey = userSessionKey(userId, String(sessionId));
    const session = JSON.parse(redisStore.get(sessionKey) as string);
    session.tokenFamily = family;
    session.refreshJtiHash = hashTokenId(jti);
    session.deviceId = "original-device";
    redisStore.set(sessionKey, JSON.stringify(session));
    const refreshToken = signRefreshToken(
      userId,
      String(sessionId),
      String(family),
      jti
    );

    await api()
      .post("/api/v1/refreshtoken")
      .set(auth(refreshToken))
      .set("x-device-id", "original-device")
      .expect(200);
    await api()
      .post("/api/v1/refreshtoken")
      .set(auth(refreshToken))
      .set("x-device-id", "different-device")
      .expect(401);

    expect(redisStore.has(sessionKey)).toBe(false);
  });
});

describe("H3 activation token confidentiality", () => {
  it("preserves the registration activationToken response contract", async () => {
    const response = await api()
      .post("/api/v1/registration")
      .send({
        name: "Compatible User",
        email: "compat-registration@example.com",
        phone: "9800000000",
        password: "RegistrationSecret123",
      })
      .expect(201);
    expect(typeof response.body.activationToken).toBe("string");
    expect(response.body).not.toHaveProperty("password");
    expect(response.body.activationToken).not.toContain("RegistrationSecret123");
  });

  it("keeps the password out of the token and Redis and consumes the token once", async () => {
    const password = "PlaintextSecret123";
    const pending = {
      name: "H3 User",
      email: "h3@test.io",
      phone: "9800000000",
      password,
    };
    const { token, activationCode } = await createActivationToken(pending);
    const activationRecordKey = Array.from(redisStore.keys()).find((key) =>
      key.startsWith("activation:")
    );

    expect(token).not.toContain(password);
    expect(activationRecordKey).toBeDefined();
    expect(activationRecordKey).toBe(
      `activation:${createHash("sha256").update(token).digest("hex")}`
    );
    expect(redisStore.get(activationRecordKey as string)).not.toContain(password);

    const payload = await verifyActivationToken(token);
    expect(payload.user.password).toBe(password);
    expect(matchesActivationCode(payload, activationCode)).toBe(true);
    expect(matchesActivationCode(payload, "0000")).toBe(false);

    await consumeActivationToken(token);
    await expect(consumeActivationToken(token)).rejects.toThrow(
      /already used/
    );
  });

  it("rejects expired activation tokens and refuses a missing encryption secret", async () => {
    const pending = {
      name: "Expired User",
      email: "expired@test.io",
      phone: "9800000000",
      password: "secret123",
    };
    const { token } = await createActivationToken(pending);
    const key = Array.from(redisStore.keys()).find((item) =>
      item.startsWith("activation:")
    ) as string;
    const record = JSON.parse(redisStore.get(key) as string);
    record.expiresAt = Date.now() - 1;
    redisStore.set(key, JSON.stringify(record));
    await expect(verifyActivationToken(token)).rejects.toThrow(/expired/);

    const secret = process.env.ACTIVATION_SECRET;
    delete process.env.ACTIVATION_SECRET;
    try {
      await expect(createActivationToken(pending)).rejects.toThrow(
        /ACTIVATION_SECRET/
      );
    } finally {
      process.env.ACTIVATION_SECRET = secret;
    }
  });
});

describe("H2 VdoCipher playback authorization", () => {
  it("rejects unentitled video ids before contacting VdoCipher", async () => {
    const course = await makeCourse({
      demoUrl: "demo-video",
      courseData: [
        { title: "Bio lesson", subject: "Bio", videoUrl: "paid-bio-video" },
      ],
    });
    const stranger = await makeUser("h2-stranger@test.io");
    const buyer = await makeUser("h2-buyer@test.io", {
      subjects: [{ courseId: String(course._id), subject: "Bio" }],
    });
    const strangerToken = await tokenFor(stranger);
    const buyerToken = await tokenFor(buyer);

    await api()
      .post("/api/v1/getVdoCipherOTP")
      .set(auth(strangerToken))
      .send({ videoId: "paid-bio-video" })
      .expect(403);
    expect(axios.post).not.toHaveBeenCalled();

    await api()
      .post("/api/v1/getVdoCipherOTP")
      .set(auth(buyerToken))
      .send({ videoId: "paid-bio-video" })
      .expect(200);
    expect(axios.post).toHaveBeenCalledTimes(1);
    for (let count = 0; count < 9; count++) {
      await api()
        .post("/api/v1/getVdoCipherOTP")
        .set(auth(buyerToken))
        .send({ videoId: "paid-bio-video" })
        .expect(200);
    }
    await api()
      .post("/api/v1/getVdoCipherOTP")
      .set(auth(buyerToken))
      .send({ videoId: "paid-bio-video" })
      .expect(429);

    const anonymous = await authorizeVideoPlayback(null, "paid-bio-video");
    expect(anonymous.allowed).toBe(false);
    const missing = await authorizeVideoPlayback(buyer, "no-such-video");
    expect(missing.reason).toBe("video_not_found");
    const preview = await authorizeVideoPlayback(stranger, "demo-video");
    expect(preview.allowed).toBe(true);
    expect(preview.preview).toBe(true);
  });
});

describe("H5 course resource authorization", () => {
  it("scopes progress, Q&A and full-document responses to unlocked subjects", async () => {
    const course = await makeCourse({
      notes: [{ title: "SECRET NOTE", url: "secret", public_id: "secret" }],
      slides: [{ title: "SECRET SLIDE", url: "secret", public_id: "secret" }],
      courseData: [
        { title: "Bio lesson", subject: "Bio", videoUrl: "bio-video" },
        { title: "Chem lesson", subject: "Chem", videoUrl: "chem-video" },
      ],
    });
    const courseId = String(course._id);
    const bioId = String(course.courseData[0]._id);
    const chemId = String(course.courseData[1]._id);
    const buyer = await makeUser("h5-buyer@test.io", {
      subjects: [{ courseId, subject: "Bio" }],
    });
    const stranger = await makeUser("h5-stranger@test.io");
    const buyerToken = await tokenFor(buyer);
    const strangerToken = await tokenFor(stranger);

    await api()
      .get(`/api/v1/get-course-progress/${courseId}`)
      .set(auth(strangerToken))
      .expect(403);

    await api()
      .put(`/api/v1/update-course-progress/${courseId}`)
      .set(auth(buyerToken))
      .send({ lectureId: chemId, completed: true })
      .expect(403);

    await api()
      .put(`/api/v1/update-course-progress/${courseId}`)
      .set(auth(buyerToken))
      .send({ lectureId: bioId, completed: true })
      .expect(200);

    await api()
      .put("/api/v1/add-question")
      .set(auth(buyerToken))
      .send({ courseId, contentId: chemId, question: "Chem?" })
      .expect(403);

    const question = await api()
      .put("/api/v1/add-question")
      .set(auth(buyerToken))
      .send({ courseId, contentId: bioId, question: "Bio?" })
      .expect(200);
    expect(JSON.stringify(question.body)).not.toContain("SECRET NOTE");
    expect(JSON.stringify(question.body)).not.toContain("SECRET SLIDE");
    expect(question.body.content).toHaveLength(1);
  });

  it("sanitizes cached public courses and prevents cross-user quiz attempt access", async () => {
    const course = await makeCourse({
      notes: [{ title: "Hidden note", url: "private-note", public_id: "note" }],
      slides: [{ title: "Hidden slide", url: "private-slide", public_id: "slide" }],
      courseData: [
        {
          title: "Hidden lesson",
          subject: "Bio",
          videoUrl: "private-video",
          suggestion: "private-suggestion",
          links: [{ title: "Hidden", url: "private-link" }],
        },
      ],
    });
    const courseId = String(course._id);
    redisStore.set(
      `course:public:${courseId}`,
      JSON.stringify(course.toObject())
    );

    const publicResponse = await api()
      .get(`/api/v1/get-course/${courseId}`)
      .expect(200);
    const publicJson = JSON.stringify(publicResponse.body);
    expect(publicJson).not.toContain("private-note");
    expect(publicJson).not.toContain("private-slide");
    expect(publicJson).not.toContain("private-video");
    expect(publicJson).not.toContain("private-suggestion");
    expect(publicJson).not.toContain("private-link");

    const quiz = await makeQuiz();
    const owner = await makeUser("h5-attempt-owner@test.io");
    const other = await makeUser("h5-attempt-other@test.io");
    const ownerToken = await tokenFor(owner);
    const otherToken = await tokenFor(other);
    const started = await api()
      .post("/api/v1/start-attempt")
      .set(auth(ownerToken))
      .send({ quizId: String(quiz._id) })
      .expect(201);
    const attemptId = String(started.body.attempt._id);

    await api()
      .get(`/api/v1/attempts/${attemptId}`)
      .set(auth(otherToken))
      .expect(403);
    await api()
      .post(`/api/v1/attempts/${attemptId}/submit`)
      .set(auth(otherToken))
      .send({ answers: [] })
      .expect(403);
    expect(await AttemptModel.countDocuments({ _id: attemptId })).toBe(1);
  });
});

describe("purchased course quizzes", () => {
  it.each([false, true])("unlocks linked quizzes after QR approval (subject purchase: %s)", async (subjectOnly) => {
    const admin = await makeUser(`quiz-payment-admin-${subjectOnly}@test.io`, { role: "admin" });
    const buyer = await makeUser(`quiz-payment-buyer-${subjectOnly}@test.io`);
    const buyerToken = await tokenFor(buyer);
    const inheritedCourse = await makeCourse();
    const quiz = await makeQuiz({ courseId: inheritedCourse._id });
    const otherQuiz = await makeQuiz({ category: "Chemistry" });
    const course = await makeCourse({
      quizzes: [quiz._id, otherQuiz._id],
      courseData: [
        { title: "Biology lesson", subject: "Bio" },
        { title: "Chemistry lesson", subject: "Chemistry" },
      ],
      subjectPrices: [{ subject: "Bio", price: 50 }, { subject: "Chemistry", price: 50 }],
    });
    const courseId = String(course._id);
    const payment = await PaymentModel.create({
      userId: String(buyer._id),
      courseId,
      subjects: subjectOnly ? ["Bio"] : [],
      methodId: "manual-qr",
      amount: subjectOnly ? 50 : 100,
      transactionCode: `COURSE-QUIZ-${subjectOnly}`,
    });

    const start = (quizId: string) =>
      api().post("/api/v1/start-attempt").set(auth(buyerToken)).send({ quizId });
    await start(String(quiz._id)).expect(403);

    const cacheKey = userCacheKey(String(buyer._id));
    const staleUser = redisStore.get(cacheKey)!;
    await api().post(`/api/v1/admin/approve-payment/${payment._id}`).set(auth(await tokenFor(admin))).expect(200);
    const cachedUser = JSON.parse(redisStore.get(cacheKey)!);
    expect(cachedUser[subjectOnly ? "subjects" : "courses"]).toEqual(expect.arrayContaining([
      expect.objectContaining({ courseId }),
    ]));

    // Simulate a purchase approved before the session cache write was fixed.
    redisStore.set(cacheKey, staleUser);
    const resources = await api().get(`/api/v1/get-course-resources/${courseId}`).set(auth(buyerToken)).expect(200);
    expect(resources.body.quizzes).toEqual(expect.arrayContaining([
      expect.objectContaining({ _id: String(quiz._id), unlocked: true }),
      expect.objectContaining({ _id: String(otherQuiz._id), unlocked: !subjectOnly }),
    ]));
    await start(String(quiz._id)).expect(201);
    await start(String(otherQuiz._id)).expect(subjectOnly ? 403 : 201);
  });
});

describe("admin mock test results", () => {
  it("paginates completed student scores and restricts them to admins", async () => {
    const mock = await makeQuiz({ type: "Mock" });
    const regularQuiz = await makeQuiz();
    const student = await makeUser("mock-results-student@test.io");
    const admin = await makeUser("mock-results-admin@test.io", { role: "admin" });
    const quizId = String(mock._id);
    const studentId = String(student._id);
    await AttemptModel.insertMany([
      ...Array.from({ length: 26 }, (_, index) => ({
        quizId,
        userId: studentId,
        status: "completed",
        score: index % 2 ? 5 : 0,
        totalMarks: 5,
        percentage: index % 2 ? 100 : 0,
        submittedAt: new Date(Date.UTC(2026, 0, 1, 0, index)),
        answers: [{ questionIndex: 0, selectedIndex: 0 }],
      })),
      { quizId, userId: studentId, status: "in-progress" },
      { quizId, userId: String(admin._id), status: "completed" },
      { quizId: String(regularQuiz._id), userId: studentId, status: "completed" },
    ]);

    const route = `/api/v1/admin/mock-tests/${quizId}/results`;
    const adminToken = await tokenFor(admin);
    await api().get(route).expect(401);
    await api().get(route).set(auth(await tokenFor(student))).expect(403);

    const first = await api().get(route).set(auth(adminToken)).expect(200);
    expect(first.headers["cache-control"]).toBe("private, no-store");
    expect(first.body).toMatchObject({ page: 1, total: 26, totalPages: 2 });
    expect(first.body.results).toHaveLength(25);
    expect(first.body.results[0]).toMatchObject({
      student: { name: student.name, email: student.email },
      score: 5, totalMarks: 5, percentage: 100,
      submittedAt: "2026-01-01T00:25:00.000Z",
    });
    expect(first.body.results[0]).not.toHaveProperty("answers");

    const second = await api().get(`${route}?page=2`).set(auth(adminToken)).expect(200);
    expect(second.body.results).toHaveLength(1);
    expect(second.body.results[0].score).toBe(0);
    await api().get(`/api/v1/admin/mock-tests/${regularQuiz._id}/results`).set(auth(adminToken)).expect(404);
  });
});

describe("H6 Khalti payment binding", () => {
  it("binds an intent to its user, course and amount and is single-use", async () => {
    const course = await makeCourse();
    const user = await makeUser("h6@test.io");
    const token = await tokenFor(user);

    (axios.post as jest.Mock).mockResolvedValueOnce({ data: { pidx: "pidx-1" } });
    const initiated = await api()
      .post("/api/v1/payment/initiate-khalti")
      .set(auth(token))
      .send({ courseId: String(course._id) })
      .expect(201);
    expect(initiated.body.intentId).toBeDefined();

    const intent = await PaymentIntentModel.findOne({
      intentId: initiated.body.intentId,
    });
    expect(intent).not.toBeNull();
    expect(String(intent?.userId)).toBe(String(user._id));
    expect(intent?.pidx).toBe("pidx-1");

    await expect(
      verifyAndConsumeKhaltiIntent({
        pidx: "pidx-1",
        userId: String(await makeUser("h6-other@test.io").then((u) => u._id)),
        kind: "COURSE",
        amount: intent?.amount ?? 0,
        courseId: String(course._id),
      })
    ).rejects.toThrow(/not found/);

    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        status: "Completed",
        total_amount: intent?.amount,
        purchase_order_id: intent?.intentId,
        transaction_id: "transaction-1",
      },
    });
    const consumed = await verifyAndConsumeKhaltiIntent({
      pidx: "pidx-1",
      userId: String(user._id),
      kind: "COURSE",
      amount: intent?.amount ?? 0,
      courseId: String(course._id),
    });
    expect(consumed.intent.status).toBe("CONSUMED");

    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        status: "Completed",
        total_amount: intent?.amount,
        purchase_order_id: intent?.intentId,
        transaction_id: "transaction-1",
      },
    });
    const replay = await verifyAndConsumeKhaltiIntent({
      pidx: "pidx-1",
      userId: String(user._id),
      kind: "COURSE",
      amount: intent?.amount ?? 0,
      courseId: String(course._id),
    });
    expect(replay.intent.status).toBe("CONSUMED");
    expect(await PaymentIntentModel.countDocuments({ transactionId: "transaction-1" })).toBe(1);
  });

  it("rejects expired intents and mismatched currency or Khalti order IDs", async () => {
    const user = await makeUser("h6-expiry@test.io");
    const course = await makeCourse();
    const expired = await PaymentIntentModel.create({
      intentId: "expired-intent",
      userId: String(user._id),
      kind: "COURSE",
      courseId: String(course._id),
      amount: 10000,
      currency: "NPR",
      pidx: "pidx-expired",
      status: "PENDING",
      expiresAt: new Date(Date.now() - 1000),
    });
    await expect(
      verifyAndConsumeKhaltiIntent({
        pidx: expired.pidx,
        userId: String(user._id),
        kind: "COURSE",
        amount: 10000,
        courseId: String(course._id),
      })
    ).rejects.toThrow(/expired/);
    expect(axios.post).not.toHaveBeenCalled();

    const valid = await PaymentIntentModel.create({
      intentId: "currency-intent",
      userId: String(user._id),
      kind: "COURSE",
      courseId: String(course._id),
      amount: 10000,
      currency: "NPR",
      pidx: "pidx-currency",
      status: "PENDING",
      expiresAt: new Date(Date.now() + 60_000),
    });
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        status: "Completed",
        total_amount: 10000,
        currency: "USD",
        purchase_order_id: valid.intentId,
      },
    });
    await expect(
      verifyAndConsumeKhaltiIntent({
        pidx: valid.pidx,
        userId: String(user._id),
        kind: "COURSE",
        amount: 10000,
        courseId: String(course._id),
      })
    ).rejects.toThrow(/currency mismatch/);

    const wrongOrder = await PaymentIntentModel.create({
      intentId: "wrong-order-intent",
      userId: String(user._id),
      kind: "COURSE",
      courseId: String(course._id),
      amount: 10000,
      currency: "NPR",
      pidx: "pidx-wrong-order",
      status: "PENDING",
      expiresAt: new Date(Date.now() + 60_000),
    });
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        status: "Completed",
        total_amount: 10000,
        purchase_order_id: "another-order",
      },
    });
    await expect(
      verifyAndConsumeKhaltiIntent({
        pidx: wrongOrder.pidx,
        userId: String(user._id),
        kind: "COURSE",
        amount: 10000,
        courseId: String(course._id),
      })
    ).rejects.toThrow(/order mismatch/);
    expect(
      (await PaymentIntentModel.findById(wrongOrder._id))?.status
    ).toBe("FAILED");

    const refunded = await PaymentIntentModel.create({
      intentId: "refunded-intent",
      userId: String(user._id),
      kind: "COURSE",
      courseId: String(course._id),
      amount: 10000,
      currency: "NPR",
      pidx: "pidx-refunded",
      status: "PENDING",
      expiresAt: new Date(Date.now() + 60_000),
    });
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        pidx: refunded.pidx,
        status: "Refunded",
        total_amount: 10000,
        purchase_order_id: refunded.intentId,
      },
    });
    await expect(
      verifyAndConsumeKhaltiIntent({
        pidx: refunded.pidx,
        userId: String(user._id),
        kind: "COURSE",
        amount: 10000,
        courseId: String(course._id),
      })
    ).rejects.toThrow(/refunded/);
    expect(
      (await PaymentIntentModel.findById(refunded._id))?.status
    ).toBe("REFUNDED");
  });

  it("does not consume pending payments or reuse a Khalti transaction ID", async () => {
    const user = await makeUser("h6-states@test.io");
    const course = await makeCourse();
    const pending = await PaymentIntentModel.create({
      intentId: "pending-intent",
      userId: String(user._id),
      kind: "COURSE",
      courseId: String(course._id),
      amount: 10000,
      currency: "NPR",
      pidx: "pidx-pending",
      status: "PENDING",
      expiresAt: new Date(Date.now() + 60_000),
    });
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        status: "Pending",
        purchase_order_id: pending.intentId,
      },
    });
    await expect(
      verifyAndConsumeKhaltiIntent({
        pidx: pending.pidx,
        userId: String(user._id),
        kind: "COURSE",
        amount: 10000,
        courseId: String(course._id),
      })
    ).rejects.toThrow(/pending/);
    expect(
      (await PaymentIntentModel.findById(pending._id))?.status
    ).toBe("PENDING");

    const first = await PaymentIntentModel.create({
      intentId: "transaction-owner",
      userId: String(user._id),
      kind: "COURSE",
      courseId: String(course._id),
      amount: 10000,
      currency: "NPR",
      pidx: "pidx-tx-owner",
      status: "PENDING",
      expiresAt: new Date(Date.now() + 60_000),
    });
    const paymentResponse = {
      status: "Completed",
      total_amount: 10000,
      purchase_order_id: first.intentId,
      transaction_id: "shared-khalti-transaction",
    };
    (axios.post as jest.Mock).mockResolvedValueOnce({ data: paymentResponse });
    await verifyAndConsumeKhaltiIntent({
      pidx: first.pidx,
      userId: String(user._id),
      kind: "COURSE",
      amount: 10000,
      courseId: String(course._id),
    });

    const second = await PaymentIntentModel.create({
      intentId: "transaction-reuse",
      userId: String(user._id),
      kind: "COURSE",
      courseId: String(course._id),
      amount: 10000,
      currency: "NPR",
      pidx: "pidx-tx-reuse",
      status: "PENDING",
      expiresAt: new Date(Date.now() + 60_000),
    });
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: { ...paymentResponse, purchase_order_id: second.intentId },
    });
    await expect(
      verifyAndConsumeKhaltiIntent({
        pidx: second.pidx,
        userId: String(user._id),
        kind: "COURSE",
        amount: 10000,
        courseId: String(course._id),
      })
    ).rejects.toThrow(/already been used/);
    expect((await PaymentIntentModel.findById(second._id))?.status).toBe(
      "FAILED"
    );
  });

  it("grants and records a course purchase once, including on client retry", async () => {
    const course = await makeCourse();
    const user = await makeUser("h6-order@test.io");
    const token = await tokenFor(user);
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: { pidx: "pidx-course-order" },
    });

    const initiated = await api()
      .post("/api/v1/payment/initiate-khalti")
      .set(auth(token))
      .send({ courseId: String(course._id) })
      .expect(201);
    const intentId = String(initiated.body.intentId);
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        status: "Completed",
        total_amount: 10000,
        purchase_order_id: intentId,
        transaction_id: "transaction-course-order",
      },
    });

    const purchase = {
      courseId: String(course._id),
      payment_info: {
        provider: "khalti",
        pidx: "pidx-course-order",
        intentId,
      },
    };
    await api()
      .post("/api/v1/create-order")
      .set(auth(token))
      .send(purchase)
      .expect(201);

    const grantedUser = await userModel.findById(user._id);
    expect(grantedUser?.courses.filter((entry) => entry.courseId === String(course._id)))
      .toHaveLength(1);
    expect(grantedUser?.courses[0].entitlementSource).toBe("payment");
    expect(grantedUser?.courses[0].coursePaymentIntentIds).toContain(intentId);
    expect(await OrderModel.countDocuments({ paymentIntentId: intentId })).toBe(1);

    await api()
      .post("/api/v1/create-order")
      .set(auth(token))
      .send(purchase)
      .expect(200);
    expect(await OrderModel.countDocuments({ paymentIntentId: intentId })).toBe(1);
    const userAfterRetry = await userModel.findById(user._id);
    expect(userAfterRetry?.courses.filter((entry) => entry.courseId === String(course._id)))
      .toHaveLength(1);
  });

  it("reconciles partial refunds and revokes only the linked course entitlement", async () => {
    const course = await makeCourse({ purchased: 1 });
    const user = await makeUser("h6-refund-course@test.io", {
      courses: [
        {
          courseId: String(course._id),
          grantedAt: new Date(),
          expiresAt: null,
          entitlementSource: "payment",
          coursePaymentIntentIds: ["refund-course-intent"],
        },
      ],
    });
    const intent = await PaymentIntentModel.create({
      intentId: "refund-course-intent",
      userId: String(user._id),
      kind: "COURSE",
      courseId: String(course._id),
      amount: 10000,
      currency: "NPR",
      pidx: "pidx-refund-course",
      transactionId: "tx-refund-course",
      status: "CONSUMED",
      paymentInfo: { status: "Completed" },
      nextReconciliationAt: new Date(Date.now() - 1000),
      expiresAt: new Date(Date.now() - 60_000),
    });
    await OrderModel.create({
      courseId: String(course._id),
      userId: String(user._id),
      paymentIntentId: intent.intentId,
      payment_info: { provider: "khalti", status: "Completed" },
    });
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        pidx: intent.pidx,
        status: "Partially Refunded",
        total_amount: intent.amount,
        purchase_order_id: intent.intentId,
        transaction_id: intent.transactionId,
        refunded: false,
      },
    });

    await reconcileKhaltiRefunds();

    expect((await PaymentIntentModel.findById(intent._id))?.status).toBe("REFUNDED");
    expect((await PaymentIntentModel.findById(intent._id))?.refundedAt).toBeInstanceOf(Date);
    expect((await userModel.findById(user._id))?.courses).toHaveLength(0);
    expect((await CourseModel.findById(course._id))?.purchased).toBe(0);
    expect(
      (await OrderModel.findOne({ paymentIntentId: intent.intentId }))?.payment_info
    ).toMatchObject({ status: "Partially Refunded", refunded: true });
    await reconcileKhaltiRefunds();
    expect(axios.post).toHaveBeenCalledTimes(1);
  });

  it("does not revoke access for a refund lookup with mismatched order binding", async () => {
    const course = await makeCourse();
    const user = await makeUser("h6-refund-binding@test.io", {
      courses: [
        {
          courseId: String(course._id),
          grantedAt: new Date(),
          expiresAt: null,
          entitlementSource: "payment",
          coursePaymentIntentIds: ["refund-binding-intent"],
        },
      ],
    });
    const intent = await PaymentIntentModel.create({
      intentId: "refund-binding-intent",
      userId: String(user._id),
      kind: "COURSE",
      courseId: String(course._id),
      amount: 10000,
      currency: "NPR",
      pidx: "pidx-refund-binding",
      transactionId: "tx-refund-binding",
      status: "CONSUMED",
      paymentInfo: { status: "Completed" },
      nextReconciliationAt: new Date(Date.now() - 1000),
      expiresAt: new Date(Date.now() - 60_000),
    });
    (axios.post as jest.Mock).mockResolvedValueOnce({
      data: {
        pidx: intent.pidx,
        status: "Refunded",
        total_amount: intent.amount,
        purchase_order_id: "another-intent",
        transaction_id: intent.transactionId,
        refunded: true,
      },
    });
    const errorSpy = jest.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      await reconcileKhaltiRefunds();
    } finally {
      errorSpy.mockRestore();
    }

    expect((await PaymentIntentModel.findById(intent._id))?.status).toBe(
      "CONSUMED"
    );
    expect((await userModel.findById(user._id))?.courses).toHaveLength(1);
  });

  it("revokes a paid subject bundle and cancels a refunded subscription", async () => {
    const course = await makeCourse({
      purchased: 1,
      subjectPrices: [
        { subject: "Bio", price: 50 },
        { subject: "Chem", price: 50 },
      ],
      courseData: [
        { title: "Bio lesson", subject: "Bio" },
        { title: "Chem lesson", subject: "Chem" },
      ],
    });
    const user = await makeUser("h6-refund-subject@test.io", {
      subjects: [
        {
          courseId: String(course._id),
          subject: "Bio",
          entitlementSource: "payment",
          paymentIntentIds: ["refund-subject-intent"],
        },
        {
          courseId: String(course._id),
          subject: "Chem",
          entitlementSource: "other",
          unattributedSource: true,
        },
      ],
      courses: [
        {
          courseId: String(course._id),
          grantedAt: new Date(),
          expiresAt: null,
          entitlementSource: "subject_bundle",
          coursePaymentIntentIds: [],
          unattributedSource: false,
        },
      ],
    });
    const subjectIntent = await PaymentIntentModel.create({
      intentId: "refund-subject-intent",
      userId: String(user._id),
      kind: "COURSE",
      courseId: String(course._id),
      subject: "Bio",
      amount: 5000,
      currency: "NPR",
      pidx: "pidx-refund-subject",
      transactionId: "tx-refund-subject",
      status: "CONSUMED",
      paymentInfo: { status: "Completed" },
      nextReconciliationAt: new Date(Date.now() - 1000),
      expiresAt: new Date(Date.now() - 60_000),
    });
    const subscriptionIntent = await PaymentIntentModel.create({
      intentId: "refund-subscription-intent",
      userId: String(user._id),
      kind: "SUBSCRIPTION",
      planId: "plan-refund",
      amount: 5000,
      currency: "NPR",
      pidx: "pidx-refund-subscription",
      transactionId: "tx-refund-subscription",
      status: "CONSUMED",
      paymentInfo: { status: "Completed" },
      nextReconciliationAt: new Date(Date.now() - 1000),
      expiresAt: new Date(Date.now() - 60_000),
    });
    const subscription = await SubscriptionModel.create({
      userId: String(user._id),
      planId: "plan-refund",
      planName: "Monthly",
      price: 50,
      status: "active",
      startDate: new Date(),
      endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      paymentIntentId: subscriptionIntent.intentId,
      payment_info: { provider: "khalti", status: "Completed" },
    });
    (axios.post as jest.Mock).mockImplementation(
      async (_url: string, requestBody: { pidx: string }) => {
        const intent =
          requestBody.pidx === subjectIntent.pidx
            ? subjectIntent
            : subscriptionIntent;
        return {
          data: {
            pidx: intent.pidx,
            status: "Refunded",
            total_amount: intent.amount,
            purchase_order_id: intent.intentId,
            transaction_id: intent.transactionId,
            refunded: true,
          },
        };
      }
    );

    await reconcileKhaltiRefunds();

    expect((await PaymentIntentModel.findById(subjectIntent._id))?.status).toBe(
      "REFUNDED"
    );
    expect(
      (await PaymentIntentModel.findById(subscriptionIntent._id))?.status
    ).toBe("REFUNDED");
    const updatedUser = await userModel.findById(user._id);
    expect(updatedUser?.subjects.map((entry) => entry.subject)).toEqual(["Chem"]);
    expect(updatedUser?.courses).toHaveLength(0);
    expect((await CourseModel.findById(course._id))?.purchased).toBe(0);
    expect((await SubscriptionModel.findById(subscription._id))?.status).toBe(
      "cancelled"
    );
    expect(
      (await PaymentIntentModel.findById(subscriptionIntent._id))?.status
    ).toBe("REFUNDED");
  });
});
