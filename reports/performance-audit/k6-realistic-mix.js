import http from "k6/http";
import { SharedArray } from "k6/data";
import { Counter, Trend } from "k6/metrics";
import { sleep } from "k6";

const routeLatency = new Trend("route_latency_ms", true);
const routeStatusCount = new Counter("route_status_count");

const apiUrl = __ENV.STAGING_API_URL;
if (!apiUrl || __ENV.TEST_ENV !== "staging") {
  throw new Error("Set TEST_ENV=staging and STAGING_API_URL to an isolated staging API");
}

const target = apiUrl.match(/^https?:\/\/(\[[^\]]+\]|[^/:?#]+)/i);
if (!target) {
  throw new Error("STAGING_API_URL must be an absolute HTTP(S) URL");
}
const hostname = target[1].replace(/^\[|\]$/g, "").toLowerCase();
if (
  hostname === "api.super100.online" ||
  hostname === "super100.online" ||
  hostname === "www.super100.online"
) {
  throw new Error("Production host is not allowed in this load test");
}

const apiBase = apiUrl.replace(/\/+$/, "");
const vus = Number(__ENV.VUS);
if (!Number.isSafeInteger(vus) || vus < 1) {
  throw new Error("Set VUS to the same virtual-user count for baseline and comparison");
}

const duration = __ENV.DURATION || "2m";
const durationParts = duration.match(/^(\d+)(s|m)$/);
const durationSeconds = durationParts
  ? Number(durationParts[1]) * (durationParts[2] === "m" ? 60 : 1)
  : 0;
if (durationSeconds < 1 || durationSeconds > 240) {
  throw new Error("DURATION must be between 1 second and 4 minutes to avoid access-token expiry");
}

const accessTokens = new SharedArray("staging access tokens", () =>
  JSON.parse(__ENV.AUTH_TOKENS_JSON || "[]")
);
const loginUsers = new SharedArray("staging login users", () =>
  JSON.parse(__ENV.LOGIN_USERS_JSON || "[]")
);
if (accessTokens.length < vus || loginUsers.length < vus) {
  throw new Error("Provide one dedicated staging token and login user per VU");
}
if (
  accessTokens.some((token) => typeof token !== "string" || token.length === 0) ||
  loginUsers.some(
    (user) =>
      typeof user?.email !== "string" ||
      typeof user?.password !== "string" ||
      user.email.length === 0 ||
      user.password.length === 0
  )
) {
  throw new Error("Staging tokens and login users have an invalid format");
}

export const options = {
  scenarios: {
    realistic_mix: {
      executor: "constant-vus",
      vus,
      duration,
    },
  },
  summaryTrendStats: ["avg", "min", "med", "p(50)", "p(95)", "p(99)", "max"],
};

const requestOptions = (route, token) => ({
  headers: token ? { Authorization: `Bearer ${token}` } : {},
  tags: { name: route, route, phase: "load" },
});

const record = (route, response) => {
  routeLatency.add(response.timings.duration, { route, phase: "load" });
  routeStatusCount.add(1, {
    route,
    phase: "load",
    status: String(response.status),
  });
};

const login = (credentials, phase = "load") => {
  const response = http.post(
    `${apiBase}/login`,
    JSON.stringify({
      email: credentials.email,
      password: credentials.password,
    }),
    {
      headers: { "Content-Type": "application/json" },
      tags: { name: "POST /login", route: "POST /login", phase },
    }
  );
  if (phase === "load") record("POST /login", response);
  return response;
};

export default function () {
  const userIndex = __VU - 1;
  const loginUser = loginUsers[userIndex];
  let token = accessTokensByVu[userIndex] || accessTokens[userIndex];
  const choice = Math.random();

  if (choice < 0.02) {
    const logoutResponse = http.post(
      `${apiBase}/logout`,
      null,
      requestOptions("POST /logout", token)
    );
    record("POST /logout", logoutResponse);

    const loginResponse = login(loginUser);
    const refreshedToken = loginResponse.json("accessToken");
    if (loginResponse.status === 200 && typeof refreshedToken === "string") {
      token = refreshedToken;
      accessTokensByVu[userIndex] = token;
    }
  } else if (choice < 0.37) {
    const response = http.get(
      `${apiBase}/get-courses`,
      requestOptions("GET /get-courses", token)
    );
    record("GET /get-courses", response);
  } else if (choice < 0.57) {
    const response = http.get(
      `${apiBase}/my-dashboard`,
      requestOptions("GET /my-dashboard", token)
    );
    record("GET /my-dashboard", response);
  } else if (choice < 0.72) {
    const category = encodeURIComponent(__ENV.QUIZ_CATEGORY || "Physics");
    const examType = encodeURIComponent(__ENV.EXAM_TYPE || "CEE");
    const response = http.get(
      `${apiBase}/get-quizzes?category=${category}&examType=${examType}`,
      requestOptions("GET /get-quizzes", token)
    );
    record("GET /get-quizzes", response);
  } else if (choice < 0.82) {
    const response = http.get(
      `${apiBase}/get-my-notifications?limit=20`,
      requestOptions("GET /get-my-notifications", token)
    );
    record("GET /get-my-notifications", response);
  } else {
    const response = http.get(
      `${apiBase}/my-payments`,
      requestOptions("GET /my-payments", token)
    );
    record("GET /my-payments", response);
  }

  sleep(1);
}

const accessTokensByVu = {};

export function handleSummary(data) {
  return {
    [__ENV.SUMMARY_FILE || "performance-summary.json"]: JSON.stringify(
      data,
      null,
      2
    ),
  };
}
