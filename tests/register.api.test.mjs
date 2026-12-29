import assert from "node:assert/strict";
import { test } from "node:test";
import mongoose from "mongoose";
import { verify } from "argon2";
import { getUserModel } from "../src/modules/auth/models/user.model.ts";
import { createRegistrationHandler } from "../src/modules/auth/register-api.ts";
import { createRateLimit } from "../src/lib/api/rate-limit.ts";
import { apiResponse } from "../src/lib/api/response.ts";
import { registerFormSchema } from "../src/modules/auth/schemas/register.ts";

process.env.NODE_ENV = "test";
const origin = "http://localhost:3000";
process.env.APP_ORIGINS = origin;
process.env.TRUST_PROXY = "false";
const valid = {
  name: " Test User ",
  email: "Sample@Example.com",
  password: "sample password",
};
const headers = {
  "content-type": "application/json; charset=utf-8",
  origin,
  "x-mmm-request": "1",
};
function request(data = valid, extra = {}, method = "POST") {
  const body =
    method === "GET"
      ? undefined
      : typeof data === "string" || data instanceof ReadableStream
        ? data
        : JSON.stringify(data);
  return new Request(origin + "/api/v1/auth/register", {
    method,
    body,
    headers: { ...headers, ...extra },
    duplex: "half",
  });
}
async function check(response, status, code) {
  assert.equal(response.status, status);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert(!response.headers.has("set-cookie"));
  const body = await response.json();
  const id = response.headers.get("x-request-id");
  assert.ok(id);
  assert.equal(body.success, status === 201);
  if (code) {
    assert.equal(body.error.code, code);
    assert.equal(body.requestId, id);
    assert(!body.data);
  }
  assert(!JSON.stringify(body).includes(valid.password));
  assert(!JSON.stringify(body).includes("sensitive-internal-detail"));
  return body;
}
function noDatabase(t) {
  const connect = t.mock.fn(async () => {
    throw Error("Unexpected database call");
  });
  t.after(() => assert.equal(connect.mock.callCount(), 0));
  return createRegistrationHandler(connect);
}

test("method, exact origin, host and first-party header are required", async (t) => {
  const handle = noDatabase(t);
  const get = await handle(request(valid, {}, "GET"));
  assert.equal(get.headers.get("allow"), "POST");
  await check(get, 405, "METHOD_NOT_ALLOWED");
  for (const patch of [
    { origin: "" },
    { origin: "null" },
    { origin: origin + ".invalid" },
    { host: "other.example" },
    { "x-mmm-request": "" },
    { "x-mmm-request": "0" },
  ]) {
    await check(await handle(request(valid, patch)), 403, "FORBIDDEN");
  }
});
test("rejects invalid content types, JSON and oversized bodies, including chunked UTF-8", async (t) => {
  const handle = noDatabase(t);
  await check(
    await handle(request(valid, { "content-type": "text/plain" })),
    415,
    "UNSUPPORTED_MEDIA_TYPE",
  );
  await check(await handle(request("{")), 400, "BAD_REQUEST");
  await check(
    await handle(request(valid, { "content-length": "8193" })),
    413,
    "PAYLOAD_TOO_LARGE",
  );
  const stream = new ReadableStream({
    start(controller) {
      for (let i = 0; i < 3; i++)
        controller.enqueue(new TextEncoder().encode("€".repeat(1024)));
      controller.close();
    },
  });
  await check(await handle(request(stream)), 413, "PAYLOAD_TOO_LARGE");
  const raw = JSON.stringify(valid);
  await check(
    await handle(request(raw.padEnd(8192, " ").slice(0, -1) + "!")),
    400,
    "BAD_REQUEST",
  );
});
test("validates fields and rejects unexpected keys before database access", async (t) => {
  for (const [field, value] of [
    ["name", undefined],
    ["name", " A "],
    ["name", "x".repeat(101)],
    ["email", "invalid"],
    ["email", "x".repeat(243) + "@example.com"],
    ["password", "x".repeat(11)],
    ["password", "x".repeat(129)],
    ["sensitive-internal-detail", "admin"],
  ]) {
    const result = await check(
      await noDatabase(t)(request({ ...valid, [field]: value })),
      422,
      "VALIDATION_ERROR",
    );
    assert.equal(
      result.error.details[0].field,
      field in valid ? field : "body",
    );
  }
});
test("five attempts per hour, ignoring untrusted proxy headers", async (t) => {
  const handle = noDatabase(t);
  for (let i = 0; i < 5; i++)
    await check(
      await handle(request({}, { "x-real-ip": "192.0.2." + i })),
      422,
      "VALIDATION_ERROR",
    );
  const limited = await handle(
    request(valid, { "x-forwarded-for": "192.0.2.40" }),
  );
  await check(limited, 429, "RATE_LIMIT_EXCEEDED");
  assert(Number(limited.headers.get("retry-after")) > 0);
});
test("trusted proxy buckets are distinct and require a single IP", async (t) => {
  process.env.TRUST_PROXY = "true";
  t.after(() => {
    process.env.TRUST_PROXY = "false";
  });
  const handle = noDatabase(t);
  for (let i = 0; i < 6; i++)
    await check(
      await handle(request({}, { "x-real-ip": "192.0.2.1" })),
      i === 5 ? 429 : 422,
    );
  await check(await handle(request({}, { "x-real-ip": "192.0.2.2" })), 422);
  await check(
    await handle(request({}, { "x-real-ip": "127.0.0.1, 192.0.2.2" })),
    403,
  );
});
test("bounded counters expire and do not evict an active bucket", () => {
  const take = createRateLimit(1, 3600000, 1);
  take("a", 0);
  assert.throws(() => take("b", 100), { status: 429 });
  assert.throws(() => take("a", 3599999), { retryAfter: 1 });
  take("b", 3600000);
});
test("registration retries failed index initialization before writing", async () => {
  const db = mongoose.createConnection();
  db.config.autoCreate = false;
  db.config.autoIndex = true;
  const handle = createRegistrationHandler(async () => db);
  const events = [];
  // Exercise Mongoose's real init cache, mocking only the database operations.
  const createIndex = async (keys, options) => {
    assert.deepEqual(keys, { normalizedEmail: 1 });
    assert.equal(options.unique, true);
    events.push("index");
    if (events.length === 1)
      throw new mongoose.mongo.MongoNetworkError("temporary outage");
    return "normalizedEmail_1";
  };
  const insertOne = async () => {
    events.push("insert");
    return { acknowledged: true };
  };
  db.db = { collection: () => ({ createIndex, insertOne }) };
  db.readyState = 1;
  await check(await handle(request()), 503, "DATABASE_UNAVAILABLE");
  assert.deepEqual(events, ["index"]);
  await check(await handle(request()), 201);
  assert.deepEqual(events, ["index", "index", "insert"]);
});

test("successful registration returns only the normalized account DTO", async (t) => {
  const db = mongoose.createConnection();
  const User = getUserModel(db);
  t.mock.method(User, "init", async () => User);
  const insert = t.mock.method(User.collection, "insertOne", async () => ({
    acknowledged: true,
  }));
  const handle = createRegistrationHandler(async () => db);
  const result = await check(
    await handle(request(valid, { "x-request-id": "untrusted" })),
    201,
  );
  const [record] = insert.mock.calls[0].arguments;
  assert.deepEqual(result.data, {
    id: record._id.toString(),
    name: "Test User",
    email: "sample@example.com",
  });
  assert(await verify(record.passwordHash, valid.password));
});
test("only a duplicate normalized email maps to 409; failures stay private", async (t) => {
  const db = mongoose.createConnection();
  const User = getUserModel(db);
  t.mock.method(User, "init", async () => User);
  let failure;
  t.mock.method(User, "create", async () => {
    throw failure;
  });
  const handle = createRegistrationHandler(async () => db);
  for (const field of ["normalizedEmail", "_id"]) {
    failure = new mongoose.mongo.MongoServerError({
      message: "sensitive-internal-detail",
      code: 11000,
      keyPattern: { [field]: 1 },
    });
    await check(
      await handle(request()),
      field === "_id" ? 500 : 409,
      field === "_id" ? "INTERNAL_SERVER_ERROR" : "EMAIL_ALREADY_REGISTERED",
    );
  }
  failure = new mongoose.mongo.MongoNetworkError("sensitive-internal-detail");
  await check(await handle(request()), 503, "DATABASE_UNAVAILABLE");
  const offline = createRegistrationHandler(async () => {
    throw Error("sensitive-internal-detail");
  });
  await check(await offline(request()), 503, "DATABASE_UNAVAILABLE");
});

test("registration accepts 100 Unicode code points through form, API and model", async (t) => {
  const db = mongoose.createConnection();
  const User = getUserModel(db);
  t.mock.method(User, "init", async () => User);
  const insert = t.mock.method(User.collection, "insertOne", async () => ({
    acknowledged: true,
  }));
  const handle = createRegistrationHandler(async () => db);
  const letter = String.fromCodePoint(0x10400);
  for (const [name, ok] of [
    [letter, false],
    [letter + "A", true],
    ["A".repeat(99) + letter, true],
    [letter.repeat(60), true],
    [letter.repeat(101), false],
  ]) {
    const input = { ...valid, name: " " + name + " " };
    assert.equal(
      registerFormSchema.safeParse({
        ...input,
        accepted: true,
        confirmPassword: input.password,
      }).success,
      ok,
    );
    const body = await check(await handle(request(input)), ok ? 201 : 422);
    if (ok) assert.equal(body.data.name, name);
    else assert.equal(body.error.details[0].field, "name");
  }
  assert.equal(insert.mock.callCount(), 3);
});

test("public field failures return 422 and internal model errors stay private in logs and responses", async (t) => {
  const db = mongoose.createConnection();
  const User = getUserModel(db);
  t.mock.method(User, "init", async () => User);
  let fields = [];
  t.mock.method(User, "create", async () => {
    const failure = new mongoose.Error.ValidationError();
    for (const path of fields)
      failure.addError(
        path,
        new mongoose.Error.ValidatorError({
          path,
          message: "sensitive-internal-detail",
        }),
      );
    throw failure;
  });
  const handle = createRegistrationHandler(async () => db);
  const logs = t.mock.method(console, "info", () => {});
  const previous = process.env.NODE_ENV;
  t.after(() => {
    process.env.NODE_ENV = previous;
  });
  process.env.NODE_ENV = "development";
  for (fields of [
    ["name", "email"],
    ["name", "passwordHash"],
  ]) {
    const publicOnly = fields.includes("email");
    const body = await check(
      await handle(request()),
      publicOnly ? 422 : 500,
      publicOnly ? "VALIDATION_ERROR" : "INTERNAL_SERVER_ERROR",
    );
    if (publicOnly)
      assert.deepEqual(
        body.error.details.map((item) => item.field),
        fields,
      );
    else assert.equal(body.error.details, undefined);
    assert(!JSON.stringify(body).includes("MODEL_VALIDATION"));
    const log = JSON.parse(logs.mock.calls.at(-1).arguments[0]);
    assert.deepEqual(log, {
      requestId: body.requestId,
      route: "/api/v1/auth/register",
      method: "POST",
      status: publicOnly ? 422 : 500,
      errorCode: body.error.code,
      category: "MODEL_VALIDATION",
      durationMs: log.durationMs,
    });
    assert.equal(typeof log.durationMs, "number");
  }
});

test("endpoint-specific success codes preserve response headers and 204 has no body", async () => {
  for (const status of [200, 201, 202, 204]) {
    const response = await apiResponse(
      request(),
      "/example",
      status,
      async () => ({ id: "sample" }),
    );
    assert.equal(response.status, status);
    assert.ok(response.headers.get("x-request-id"));
    assert.equal(response.headers.get("cache-control"), "no-store");
    if (status === 204) {
      assert.equal(response.body, null);
      assert.equal(response.headers.has("content-type"), false);
    } else
      assert.deepEqual(await response.json(), {
        success: true,
        data: { id: "sample" },
      });
  }
});
