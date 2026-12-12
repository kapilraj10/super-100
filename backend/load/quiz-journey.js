import http from "k6/http";
import { check, sleep } from "k6";
import { Counter } from "k6/metrics";
import exec from "k6/execution";

const fixture = JSON.parse(open(__ENV.QUIZ_FIXTURE));
if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(fixture.url)) throw new Error("Use a loopback test fixture");
const users = Number(__ENV.VUS || 50);
if (!Number.isInteger(users) || users < 1 || users > fixture.tokens.length) throw new Error("Invalid VUS");
const think = Number(__ENV.THINK_SECONDS || 40);
const startSpread = Number(__ENV.START_SPREAD_SECONDS || 1);
const submitSpread = Number(__ENV.SUBMIT_SPREAD_SECONDS || 1.25);
if (![think, startSpread, submitSpread].every((value) => Number.isFinite(value) && value >= 0)) {
  throw new Error("Invalid timings");
}
const baseline = __ENV.BASELINE === "1";
const failures = new Counter("http_errors");
const clientErrors = new Counter("http_4xx");
const serverErrors = new Counter("http_5xx");
const timeouts = new Counter("timeouts");
const byWorker = new Counter("worker_requests");
const workers = Number(__ENV.WORKERS || 1);
const stages = ["details", "start", "submit", "result"];
export const options = {
  scenarios: { classroom: { executor: "per-vu-iterations", vus: users, iterations: 1, maxDuration: `${think + 75}s` } },
  summaryTrendStats: ["min", "avg", "med", "p(90)", "p(95)", "p(99)", "max"],
  thresholds: {
    checks: ["rate==1"],
    http_req_failed: ["rate==0"],
    http_req_duration: ["p(95)<1500", "p(99)<3000"],
    ...Object.fromEntries(stages.map((stage) => [`http_req_duration{stage:${stage}}`, ["p(95)<1500"]])),
    ...Object.fromEntries(Array.from({ length: workers }, (_, i) =>
      [`worker_requests{worker:${i + 1}}`, ["count>0"]])),
  },
};
const url = `${fixture.url}/api/v1`;
const answers = JSON.stringify({ answers: Array.from({ length: 40 }, (_, questionIndex) => ({ questionIndex, selectedIndex: 0 })) });
const alternate = JSON.stringify({ answers: [{ questionIndex: 0, selectedIndex: 1 }] });

function read(response) {
  try { return response.json(); } catch { return {}; }
}
function observe(response) {
  if (response.status >= 400) failures.add(1, { class: `${Math.floor(response.status / 100)}xx` });
  clientErrors.add(Number(response.status >= 400 && response.status < 500));
  serverErrors.add(Number(response.status >= 500 && response.status < 600));
  timeouts.add(Number(response.error_code === 1050));
  byWorker.add(1, { worker: response.headers["X-Quiz-Load-Worker"] ?? "1" });
  return read(response);
}
export default function () {
  const id = exec.vu.idInTest;
  const headers = { Authorization: `Bearer ${fixture.tokens[id - 1]}`, "Content-Type": "application/json" };
  const params = (stage) => ({ headers, tags: { stage }, timeout: "10s" });
  sleep(startSpread * (id % 20) / 20);
  const details = http.get(`${url}/get-quiz/${fixture.quizId}${baseline ? "" : "?summary=true"}`, params("details"));
  observe(details);
  check(details, { "details available": (r) => r.status === 200 });
  const start = [ "POST", `${url}/start-attempt`, JSON.stringify({ quizId: fixture.quizId }), params("start") ];
  const started = id % 5 === 0 ? http.batch([start, start]) : [http.request(...start)];
  const starts = started.map(observe);
  const attempt = starts[0].attempt?._id;
  const questions = starts[0].quiz?.questions;
  check(starts, {
    "starts resume one attempt": (rows) => !!attempt && rows.every((row) => row.attempt?._id === attempt),
    "40 questions and no answer key at start": () => questions?.length === 40 && questions.every((q) => q.correctIndex === undefined && q.explanation === undefined),
  });
  if (!attempt) return;
  sleep(think + submitSpread * (id % 10) / 10);
  const submit = [ "POST", `${url}/attempts/${attempt}/submit`, answers, params("submit") ];
  const submitted = id % 5 === 0 ? http.batch([submit, [submit[0], submit[1], alternate, submit[3]]]) : [http.request(...submit)];
  const results = submitted.map((response) => observe(response).result);
  check(results, {
    "submits return one persisted score": (rows) => !!rows[0] && rows.every((row) => row?._id === attempt && row?.score === rows[0].score),
    "score matches a complete submission payload": (rows) => rows[0]?.score === 40 || (id % 5 === 0 && rows[0]?.score === 0),
  });
  const result = observe(http.get(`${url}/attempts/${attempt}`, params("result"))).attempt;
  check(result, { "result review matches saved score": (row) => !!row && !!results[0] && row.score === results[0].score && row.review?.length === 40 });
}
