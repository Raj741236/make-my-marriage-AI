import assert from "node:assert/strict";
import { test } from "node:test";
import { submitRegistration } from "../src/modules/auth/api/register.ts";
import { registerFormSchema } from "../src/modules/auth/schemas/register.ts";

const data = { name: "Sample Planner", email: "planner@example.com" };
const payload = { ...data, password: "fictional-password" };
const submit = (status, body, headers) =>
  submitRegistration(payload, async () =>
    Response.json(body, { status, headers }),
  );

test("sends only registration fields with required headers and accepts a confirmed account", async () => {
  const result = await submitRegistration(
    { ...payload, accepted: true, confirmPassword: payload.password },
    async (url, options) => {
      assert.equal(url, "/api/v1/auth/register");
      assert.equal(options.method, "POST");
      assert.equal(options.headers["Content-Type"], "application/json");
      assert.equal(options.headers["X-MMM-Request"], "1");
      assert.deepEqual(JSON.parse(options.body), payload);
      assert.ok(options.signal instanceof AbortSignal);
      return Response.json(
        { success: true, data: { ...data, id: "123" } },
        { status: 201 },
      );
    },
  );
  assert.equal(result.kind, "created");
});

test("the form limits normalized email to 254 characters before submission", () => {
  const form = {
    ...payload,
    confirmPassword: payload.password,
    accepted: true,
  };
  const email =
    "a".repeat(64) +
    "@" +
    "b".repeat(63) +
    "." +
    "c".repeat(63) +
    "." +
    "d".repeat(57) +
    ".com";
  assert.equal(email.length, 254);
  assert.equal(
    registerFormSchema.parse({ ...form, email: " " + email + " " }).email,
    email,
  );
  for (const value of [email + "a", "x".repeat(8192) + "@example.com"]) {
    const result = registerFormSchema.safeParse({ ...form, email: value });
    assert.equal(result.success, false);
    assert.deepEqual(result.error.issues[0].path, ["email"]);
    assert.match(result.error.issues[0].message, /254/);
  }
});

test("403 and 413 explain what to change before trying again", async () => {
  assert.deepEqual(await submit(403, {}), {
    kind: "error",
    message:
      "Registration is unavailable from this address. Please use the configured application URL.",
  });
  assert.deepEqual(await submit(413, {}), {
    kind: "error",
    message: "Your registration details are too long. Please shorten them.",
  });
});

test("duplicate email targets the email field", async () => {
  const result = await submit(409, {});
  assert.equal(result.kind, "invalid");
  assert.equal(result.details[0].field, "email");
});

test("confirmation must match the normalized submitted email", async () => {
  const reply = (email) =>
    Response.json(
      { success: true, data: { ...data, id: "123", email } },
      { status: 201 },
    );
  const different = await submitRegistration(payload, async () =>
    reply("other@example.com"),
  );
  assert.equal(different.kind, "error");
  assert.match(different.message, /confirm registration/);
  const matching = await submitRegistration(
    { ...payload, email: " PLANNER@example.com " },
    async () => reply(data.email),
  );
  assert.equal(matching.kind, "created");
});

test("only known registration fields receive server validation messages", async () => {
  const details = [
    { field: "name", message: "Check your name." },
    { field: "password", message: "Check your password." },
  ];
  assert.deepEqual(await submit(422, { error: { details } }), {
    kind: "invalid",
    details,
  });
  for (const field of ["root", "body", "accepted", "__proto__"]) {
    assert.equal(
      (
        await submit(422, {
          error: { details: [{ field, message: "invalid" }] },
        })
      ).kind,
      "error",
    );
  }
});

test("throttling uses Retry-After seconds and handles missing or invalid headers", async () => {
  assert.equal((await submit(429, {}, { "Retry-After": "60" })).retryAfter, 60);
  for (const headers of [
    undefined,
    { "Retry-After": "-1" },
    { "Retry-After": "invalid" },
  ]) {
    const result = await submit(429, {}, headers);
    assert.equal(result.kind, "error");
    assert.equal(result.retryAfter, undefined);
  }
});

test("service failures never display internal details", async () => {
  for (const status of [403, 500, 503]) {
    const result = await submit(status, {
      error: { message: "internal details" },
    });
    assert.equal(result.kind, "error");
    assert.doesNotMatch(result.message, /internal details/);
  }
});

test("connection loss and timeouts never trigger automatic retries", async () => {
  for (const failure of [
    new TypeError("offline"),
    new DOMException("timeout", "TimeoutError"),
  ]) {
    let attempts = 0;
    const result = await submitRegistration(payload, async () => {
      attempts++;
      throw failure;
    });
    assert.equal(result.kind, "error");
    assert.equal(attempts, 1);
  }
});

test("unexpected status, incomplete account or malformed JSON cannot confirm registration", async () => {
  assert.equal(
    (await submit(200, { success: true, data: { ...data, id: "123" } })).kind,
    "error",
  );
  assert.equal((await submit(201, { success: true })).kind, "error");
  assert.equal(
    (
      await submitRegistration(
        payload,
        async () => new Response("<html>", { status: 201 }),
      )
    ).kind,
    "error",
  );
});
