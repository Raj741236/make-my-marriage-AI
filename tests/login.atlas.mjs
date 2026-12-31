import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { testUri } from "./e2e/database.ts";
import { connectDatabase } from "../src/lib/db.ts";
import { sessionModel } from "../src/modules/auth/models/session.model.ts";
import { recoveryModel } from "../src/modules/auth/models/recovery-token.model.ts";
import { resetPassword } from "../src/modules/auth/services/password-recovery.ts";
import {
  registerUser,
  verifyCredentials,
} from "../src/modules/auth/services/credentials.ts";
import {
  createLoginHandler,
  session,
  logout,
} from "../src/modules/auth/login-api.ts";
import {
  sessionCookie,
  startSession,
  currentSession,
} from "../src/modules/auth/services/session.ts";

test("Atlas login, rate limits, concurrent replacement, expiry and logout", async (t) => {
  process.env.NODE_ENV = "test";
  process.env.MONGODB_URI = testUri();
  const origin = "http://localhost:3000";
  process.env.APP_ORIGINS = origin;
  process.env.TRUST_PROXY = "false";
  const db = await connectDatabase();
  t.after(() => db.close());
  assert.equal(db.name, "mmm_test");
  const email = randomUUID() + "@example.com",
    password = " " + randomUUID() + " ";
  const users = db.collection("users"),
    sessions = db.collection("sessions");
  const filter = { normalizedEmail: email };
  assert.equal(await users.countDocuments(filter), 0);
  const login = createLoginHandler();
  function request(path, body, cookie = "", csrf = "") {
    return new Request(origin + "/api/v1/auth/" + path, {
      method: path === "session" ? "GET" : "POST",
      headers: {
        origin,
        "content-type": "application/json",
        "X-MMM-Request": "1",
        cookie,
        "X-CSRF-Token": csrf,
      },
      body: JSON.stringify(body),
    });
  }
  const signIn = (address = email, secret = password) =>
    login(request("login", { email: address, password: secret }));
  const read = (cookie) => session(request("session", undefined, cookie));
  const exit = (cookie, csrf) =>
    logout(request("logout", undefined, cookie, csrf));
  const getCookie = (res) => res.headers.get("set-cookie").split(";")[0];
  try {
    await registerUser(db, { email, name: "Sample Planner", password });
    const user = await users.findOne(filter);
    const key = { userId: user._id };
    const wrong = await signIn(email, password.trim());
    const unknown = await signIn("missing-" + email);
    assert.equal(wrong.status, 401);
    assert.deepEqual((await wrong.json()).error, (await unknown.json()).error);
    assert.equal(await sessions.countDocuments(key), 0);
    const first = await signIn(email.toUpperCase());
    assert.equal(first.status, 200);
    const cookie = getCookie(first);
    const token = cookie.slice(sessionCookie.length + 1);
    const data = (await first.json()).data;
    const record = await sessions.findOne(key);
    assert.equal(data.membership, null);
    assert.deepEqual(Object.keys(data.user).sort(), ["id", "name"]);
    assert.equal(data.user.id, user._id.toString());
    assert.ok(!JSON.stringify(record).includes(token));
    assert.equal(record.tokenDigest.length, 64);
    for (const secret of [token, password, record.tokenDigest])
      assert.ok(!JSON.stringify(data).includes(secret));
    const day = 86400000;
    assert.equal(record.expiresAt - record.createdAt, 7 * day);
    assert.equal(record.absoluteExpiresAt - record.createdAt, 30 * day);
    const indexes = await sessions.indexes();
    for (const field of ["userId", "tokenDigest"])
      assert.ok(indexes.some((x) => x.unique && x.key[field] === 1));
    assert.ok(
      indexes.some((x) => x.key.expiresAt === 1 && x.expireAfterSeconds === 0),
    );
    const soon = new Date(Date.now() + 600000);
    await sessions.updateOne(key, {
      $set: {
        expiresAt: new Date(Date.now() + 60000),
        absoluteExpiresAt: soon,
      },
    });
    assert.equal((await read(cookie)).status, 200);
    assert.deepEqual((await sessions.findOne(key)).expiresAt, soon);
    const pair = await Promise.all([signIn(), signIn()]);
    assert.deepEqual(
      pair.map((r) => r.status),
      [200, 200],
    );
    assert.equal(await sessions.countDocuments(key), 1);
    assert.equal((await read(cookie)).status, 401);
    assert.equal((await exit(cookie, data.csrfToken)).status, 401);
    const checks = await Promise.all(pair.map((res) => read(getCookie(res))));
    assert.deepEqual(checks.map((r) => r.status).sort(), [200, 401]);
    const active = getCookie(pair[checks.findIndex((r) => r.ok)]);
    assert.equal((await exit(active, data.csrfToken)).status, 403);
    await sessions.updateOne(key, { $set: { absoluteExpiresAt: new Date(0) } });
    assert.equal((await read(active)).status, 401);
    const idle = getCookie(await signIn());
    await sessions.updateOne(key, { $set: { expiresAt: new Date(0) } });
    assert.equal((await read(idle)).status, 401);
    const final = await signIn();
    const current = getCookie(final);
    const result = await exit(current, (await final.json()).data.csrfToken);
    assert.equal(result.status, 204);
    assert.match(result.headers.get("set-cookie"), /Max-Age=0/);
    assert.equal(await sessions.countDocuments(key), 0);
    for (let i = 0; i < 5; i++)
      assert.equal((await signIn(email, "wrong")).status, 401);
    const blocked = await signIn(email.toUpperCase());
    assert.equal(blocked.status, 429);
    assert.ok(Number(blocked.headers.get("retry-after")) > 0);
    assert.equal(blocked.headers.has("set-cookie"), false);
  } finally {
    const ids = await users.distinct("_id", filter);
    await sessions.deleteMany({ userId: { $in: ids } });
    await users.deleteMany(filter);
    assert.equal(await users.countDocuments(filter), 0);
    assert.equal(await sessions.countDocuments({ userId: { $in: ids } }), 0);
  }
});

test("login verifying the old hash during a reset cannot establish a session after commit", async (t) => {
  const db = await mongoose
    .createConnection(testUri(), { serverSelectionTimeoutMS: 10000 })
    .asPromise();
  t.after(() => db.close());
  assert.equal(db.name, "mmm_test");
  const email = randomUUID() + "@example.com";
  const password = randomUUID();
  const next = randomUUID();
  const users = db.collection("users");
  const sessions = db.collection("sessions");
  try {
    const user = await registerUser(db, {
      name: "Concurrent reset",
      email,
      password,
    });
    const userId = new mongoose.Types.ObjectId(user.id);
    // Simulate an account created before credential versions were introduced.
    await users.updateOne(
      { _id: userId },
      { $unset: { credentialVersion: "" } },
    );
    const token = randomBytes(32).toString("base64url");
    const recovery = await recoveryModel(db);
    await recovery.create({
      userId,
      tokenDigest: createHash("sha256").update(token).digest("hex"),
      expiresAt: new Date(Date.now() + 60000),
    });
    const model = await sessionModel(db);
    const remove = model.deleteMany.bind(model);
    let verified;
    // The password write has occurred inside the transaction but is still invisible
    // to an independent login. Resume that login only after the reset commits.
    t.mock.method(model, "deleteMany", async (...args) => {
      verified = await verifyCredentials(db, email, password);
      return remove(...args);
    });
    await resetPassword(db, token, next);
    assert.equal(verified.credentialVersion, 0);
    assert.equal((await users.findOne({ _id: userId })).credentialVersion, 1);
    const fresh = await verifyCredentials(db, email, next);
    const active = await startSession(db, fresh);
    await assert.rejects(startSession(db, verified), {
      code: "INVALID_CREDENTIALS",
    });
    assert.ok(await currentSession(db, active.token));
    // Even a late session write with a newer timestamp must fail on the next read.
    await sessions.updateOne(
      { userId },
      { $set: { credentialVersion: 0, createdAt: new Date() } },
    );
    assert.equal(await currentSession(db, active.token), null);
    await sessions.updateOne({ userId }, { $unset: { credentialVersion: "" } });
    assert.equal(await currentSession(db, active.token), null);
  } finally {
    const ids = await users.distinct("_id", { normalizedEmail: email });
    await sessions.deleteMany({ userId: { $in: ids } });
    await db.collection("recovery_tokens").deleteMany({ userId: { $in: ids } });
    await users.deleteMany({ normalizedEmail: email });
  }
});
