import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import nodemailer from "nodemailer";
import { testUri } from "./e2e/database.ts";
import { connectDatabase } from "../src/lib/db.ts";
import { registerUser } from "../src/modules/auth/services/credentials.ts";
import {
  startSession,
  sessionCookie,
} from "../src/modules/auth/services/session.ts";
import { createWedding } from "../src/modules/wedding/services/wedding.ts";
import {
  partnerInviteHandler,
  operationHandler,
} from "../src/modules/team/partner-invite-api.ts";
import { changeInvitation } from "../src/modules/team/services/invitations.ts";

const origin = "http://localhost:3000";
const endpoint = origin + "/api/v1/wedding/partner-invite";

test("partner API requires POST and session before delivery", async () => {
  const handle = partnerInviteHandler(() => assert.fail());
  const response = await handle(new Request(endpoint));
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "POST");
  assert.equal(
    (await handle(new Request(endpoint, { method: "POST" }))).status,
    401,
  );
});

test("partner API with isolated Atlas data and simulated SMTP", async (t) => {
  Object.assign(process.env, {
    NODE_ENV: "test",
    MONGODB_URI: testUri(),
    APP_ORIGINS: origin,
    APP_URL: origin,
    EMAIL_PROVIDER: "mailpit",
    SMTP_HOST: "127.0.0.1",
    SMTP_PORT: "1025",
    EMAIL_FROM: "Make My Marriage <noreply@makemymarriage.test>",
  });
  const db = await connectDatabase();
  assert.equal(db.name, "mmm_test");
  const account = { normalizedEmail: randomUUID() + "@example.com" };
  const recipient = { normalizedEmail: randomUUID() + "@example.com" };
  const users = db.collection("users"),
    invites = db.collection("member_invites");
  assert.equal(await users.countDocuments(account), 0);
  assert.equal(await users.countDocuments(recipient), 0);
  t.after(async () => {
    try {
      const user = await users.findOne(account);
      if (!user) return;
      const owned = { createdByUserId: user._id };
      const filter = {
        weddingId: {
          $in: await db.collection("weddings").distinct("_id", owned),
        },
      };
      await invites.deleteMany(filter);
      await db.collection("memberships").deleteMany(filter);
      await db.collection("website_settings").deleteMany(filter);
      await db.collection("weddings").deleteMany(owned);
      await db.collection("sessions").deleteMany({ userId: user._id });
      await users.deleteOne(account);
      await users.deleteOne(recipient);
      assert.equal(await invites.countDocuments(filter), 0);
    } finally {
      await db.close();
    }
  });

  const user = await registerUser(db, {
    name: "Priya & Co",
    email: account.normalizedEmail,
    password: randomUUID(),
  });
  const session = await startSession(db, { ...user, credentialVersion: 0 });
  const headers = {
    origin,
    cookie: sessionCookie + "=" + session.token,
    "content-type": "application/json",
    "x-mmm-request": "1",
    "x-csrf-token": session.data.csrfToken,
  };
  const body = {
    inviteeName: "Rahul <Test>",
    email: recipient.normalizedEmail,
  };
  const tasks = [];
  const handle = partnerInviteHandler((work) => tasks.push(work));
  const post = (payload = body, extra = {}) =>
    handle(
      new Request(endpoint, {
        method: "POST",
        headers: { ...headers, ...extra },
        body: JSON.stringify(payload),
      }),
    );
  let online = true;
  const send = t.mock.fn(async () => {});
  const smtp = t.mock.method(nodemailer, "createTransport", () => ({
    verify: async () => {
      if (!online) throw Error("offline");
    },
    sendMail: send,
  }));
  const uri = process.env.MONGODB_URI;
  try {
    delete process.env.MONGODB_URI;
    const missing = await post();
    assert.equal(missing.status, 503);
    assert.equal((await missing.json()).error.code, "DATABASE_UNAVAILABLE");
  } finally {
    process.env.MONGODB_URI = uri;
  }
  assert.equal((await post()).status, 403);
  await createWedding(db, user.id, {
    title: "Priya & Rahul",
    brideName: "Priya",
    groomName: "Rahul",
    weddingDate: "2028-05-20",
    timezone: "Asia/Kolkata",
    location: { country: "India", city: "Bengaluru", state: "Karnataka" },
    traditionCode: "telugu",
  });
  assert.equal((await post(body, { "x-csrf-token": "invalid" })).status, 403);
  assert.equal((await post({ ...body, role: "manager" })).status, 422);
  assert.equal((await post({ ...body, email: "wrong" })).status, 422);
  assert.equal(smtp.mock.callCount(), 0);
  online = false;
  assert.equal((await post()).status, 503);
  online = true;
  assert.equal((await post({ ...body, email: user.email })).status, 409);
  assert.equal(tasks.length, 0);
  const record = () => invites.findOne({ normalizedEmail: body.email });
  const status = async ({ operationId }) => {
    const res = await operationHandler(
      new Request(origin + "/api/v1/operations/" + operationId, { headers }),
      operationId,
    );
    if (res.status === 404) return "missing";
    assert.equal(res.status, 200);
    const { data } = await res.json();
    assert.deepEqual(Object.keys(data).sort(), [
      "operationId",
      "status",
      "type",
    ]);
    return data.status;
  };
  assert.equal(await record(), null);

  async function queue() {
    const response = await post();
    assert.equal(response.status, 202);
    const { data } = await response.json();
    assert.deepEqual(Object.keys(data).sort(), [
      "id",
      "intendedRole",
      "operationId",
      "status",
      "tokenVersion",
    ]);
    assert.equal(data.intendedRole, "admin");
    assert.equal(data.status, "invited");
    const saved = await record();
    assert.equal(saved.delivery.operationId, data.operationId);
    assert.equal(saved.delivery.status, "queued");
    return { data, deliver: tasks.shift() };
  }

  const failed = await queue();
  assert.equal(await status(failed.data), "queued");
  send.mock.mockImplementationOnce(async () => {
    throw Error("SMTP failure");
  });
  await failed.deliver();
  assert.equal((await record()).status, "canceled");
  assert.equal((await record()).delivery.status, "failed");
  assert.equal(await status(failed.data), "failed");

  const stopped = await queue();
  assert.equal(await status(failed.data), "missing");
  assert.equal((await post()).status, 409);
  await invites.updateOne(
    { "delivery.operationId": stopped.data.operationId },
    { $set: { "delivery.queuedAt": new Date(0) } },
  );
  assert.equal(await status(stopped.data), "uncertain");
  const delayed = await queue();
  await stopped.deliver();
  assert.equal(send.mock.callCount(), 1);

  // Simulate a failure after the original send starts but a new link replaces it.
  const started = Promise.withResolvers();
  const finish = Promise.withResolvers();
  send.mock.mockImplementationOnce(async () => {
    started.resolve();
    await finish.promise;
    throw Error("late");
  });
  const pending = delayed.deliver();
  let latest;
  try {
    await Promise.race([
      started.promise,
      pending.then(() => assert.fail("SMTP never started")),
    ]);
    await changeInvitation(db, user.id, {
      type: "cancel",
      inviteId: delayed.data.id,
      tokenVersion: delayed.data.tokenVersion,
    });
    latest = await queue();
  } finally {
    finish.resolve();
    await pending;
  }
  assert.equal((await record()).delivery.status, "queued");
  const model = db.model("MemberInvite");
  const update = model.updateOne.bind(model);
  let writes = 0;
  let offline = false;
  const persistence = t.mock.method(
    model,
    "updateOne",
    (filter, change, ...options) => {
      if (change.$set?.["delivery.status"] === "succeeded") {
        writes++;
        if (offline || writes === 1)
          return Promise.reject(Error("Simulated write failure"));
      }
      return update(filter, change, ...options);
    },
  );
  await latest.deliver();
  await latest.deliver();
  assert.equal(writes, 2);
  assert.equal(send.mock.callCount(), 3);
  const saved = await record();
  assert.equal(saved.delivery.status, "succeeded");
  assert.equal(await status(latest.data), "succeeded");
  assert.equal(saved.status, "invited");
  const message = send.mock.calls.at(-1).arguments[0];
  assert.equal(message.to, body.email);
  assert.ok(message.html.includes("Rahul &lt;Test&gt;"));
  assert.ok(message.html.includes("Priya &amp; Co"));
  assert.ok(message.html.includes("Priya &amp; Rahul"));
  assert.ok(message.text.includes("7 days"));
  const token = message.text.match(/\/invite#token=([\w-]{43})/)?.[1];
  assert.ok(token && message.html.includes(origin + "/invite#token=" + token));
  assert.equal(
    createHash("sha256").update(token).digest("hex"),
    saved.tokenDigest,
  );
  assert.ok(!JSON.stringify(saved).includes(token));
  await changeInvitation(db, user.id, {
    type: "cancel",
    inviteId: latest.data.id,
    tokenVersion: latest.data.tokenVersion,
  });
  const uncertain = await queue();
  offline = true;
  await uncertain.deliver();
  persistence.mock.restore();
  assert.equal(writes, 5);
  assert.equal(send.mock.callCount(), 4);
  assert.equal(await status(uncertain.data), "uncertain");
  assert.equal((await record()).status, "invited");
  const partner = await registerUser(db, {
    name: "Test Partner",
    email: body.email,
    password: randomUUID(),
  });
  const received = send.mock.calls
    .at(-1)
    .arguments[0].text.match(/\/invite#token=([\w-]{43})/)?.[1];
  const claimed = await changeInvitation(db, partner.id, {
    type: "claim",
    token: received,
  });
  assert.equal(claimed.status, "approved");
  await db
    .collection("weddings")
    .updateOne(
      { _id: saved.weddingId },
      { $set: { "lifecycle.state": "pending_deletion" } },
    );
  assert.equal(await status(uncertain.data), "missing");
});
