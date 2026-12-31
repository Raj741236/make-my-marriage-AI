import test from "node:test";
import assert from "node:assert/strict";
import {
  createLoginHandler,
  session,
  logout,
} from "../src/modules/auth/login-api.ts";
import { createRateLimit } from "../src/lib/api/rate-limit.ts";
import {
  cookieHeader,
  sessionCookie,
} from "../src/modules/auth/services/session.ts";

process.env.NODE_ENV = "test";
const origin = "http://localhost:3000";
process.env.APP_ORIGINS = origin;
process.env.TRUST_PROXY = "false";
const headers = {
  origin,
  "content-type": "application/json",
  "x-mmm-request": "1",
};
const valid = { email: "person@example.com", password: "test only" };
function request(data = valid, extra = {}, method = "POST") {
  return new Request(origin + "/api/v1/auth/login", {
    method,
    headers: { ...headers, ...extra },
    body:
      method === "GET"
        ? undefined
        : typeof data === "string"
          ? data
          : JSON.stringify(data),
  });
}
test("login rejects unsafe or malformed requests before database access", async () => {
  let calls = 0;
  const handle = createLoginHandler(async () => {
    calls++;
    throw Error();
  });
  for (const [req, status] of [
    [request(valid, {}, "GET"), 405],
    [request(valid, { origin: "http://another.invalid" }), 403],
    [request(valid, { "x-mmm-request": "" }), 403],
    [request(valid, { "content-type": "text/plain" }), 415],
    [request("{"), 400],
    [request("x".repeat(8193)), 413],
    [request({ ...valid, password: "a".repeat(129) }), 422],
    [request({ ...valid, id: "ignored" }), 422],
    [request({ ...valid, email: "person@" }), 422],
  ]) {
    const res = await handle(req);
    assert.equal(res.status, status);
    assert.equal(res.headers.get("cache-control"), "no-store");
    assert.equal(res.headers.has("set-cookie"), false);
    assert.ok(!JSON.stringify(await res.json()).includes(valid.password));
  }
  assert.equal(calls, 0);
});
test("database failures are safe and release account reservations", async () => {
  const handle = createLoginHandler(async () => {
    throw Error("internal fixture message");
  });
  for (let i = 0; i < 6; i++) {
    const response = await handle(request());
    assert.equal(response.status, 503);
    assert.ok(!(await response.text()).includes("internal fixture message"));
  }
});
test("session and logout require valid cookies, correct methods and request protection", async () => {
  assert.equal((await session(request())).headers.get("allow"), "GET");
  assert.equal((await session(request(valid, {}, "GET"))).status, 401);
  assert.equal((await logout(request())).status, 401);
  assert.equal(
    (
      await logout(
        request(valid, {
          cookie: sessionCookie + "=" + "a".repeat(43),
          "x-csrf-token": "bad",
        }),
      )
    ).status,
    403,
  );
  assert.equal((await logout(request(valid, { origin: "" }))).status, 403);
  assert.match(cookieHeader("abc"), /HttpOnly; SameSite=Lax/);
  assert.match(cookieHeader(""), /Max-Age=0/);
});
test("parallel reservations are bounded, expire and do not release a newer window", () => {
  const limit = createRateLimit(2, 60000);
  const release = limit.reserve("key");
  limit.reserve("key");
  assert.throws(() => limit.reserve("key"), { status: 429 });
  limit.reset("key");
  limit.reserve("key");
  release();
  limit.reserve("key");
  assert.throws(() => limit.reserve("key"), { status: 429 });
  const next = createRateLimit(1, 1000);
  next("x", 1000);
  assert.throws(() => next("x", 1999), { status: 429 });
  next("x", 2000);
});
