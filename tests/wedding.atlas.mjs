import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { testUri } from "./e2e/database.ts";
import { connectDatabase } from "../src/lib/db.ts";
import { registerUser } from "../src/modules/auth/services/credentials.ts";
import {
  startSession,
  sessionCookie,
} from "../src/modules/auth/services/session.ts";
import {
  GET,
  POST,
  PUT,
  PATCH,
  DELETE,
  HEAD,
  OPTIONS,
} from "../app/api/v1/wedding/route.ts";

const origin = "http://localhost:3000";
const endpoint = origin + "/api/v1/wedding";
const fields = {
  title: "Ramesh Weds Priya",
  brideName: "Priya",
  groomName: "Ramesh",
  weddingDate: "2028-05-20",
  timezone: "Asia/Kolkata",
  location: { country: "India", state: "Karnataka", city: "Bengaluru" },
  traditionCode: "telugu",
};
function post(headers, body = fields) {
  return POST(
    new Request(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    }),
  );
}

test("unsupported wedding methods return 405 before authentication", async () => {
  for (const [method, handle] of Object.entries({
    PUT,
    PATCH,
    DELETE,
    HEAD,
    OPTIONS,
  })) {
    const response = await handle(new Request(endpoint, { method }));
    assert.equal(response.status, 405);
    assert.equal(response.headers.get("allow"), "GET, POST");
    const id = response.headers.get("x-request-id");
    assert.ok(id);
    if (method !== "HEAD") {
      const body = await response.json();
      assert.equal(body.requestId, id);
      assert.equal(body.error.code, "METHOD_NOT_ALLOWED");
    }
  }
});

test("wedding API requires a session", async () => {
  assert.equal((await GET(new Request(endpoint))).status, 401);
  assert.equal((await post({})).status, 401);
});

test("Atlas wedding creation and membership access", async (t) => {
  process.env.NODE_ENV = "test";
  process.env.MONGODB_URI = testUri();
  process.env.APP_ORIGINS = origin;
  const db = await connectDatabase();
  t.after(() => db.close());
  assert.equal(db.name, "mmm_test");
  const users = db.collection("users");
  const weddings = db.collection("weddings");
  const members = db.collection("memberships");
  const sites = db.collection("website_settings");
  const emails = [randomUUID() + "@example.com", randomUUID() + "@example.com"];
  const filter = { normalizedEmail: { $in: emails } };
  assert.equal(await users.countDocuments(filter), 0);
  async function account(email) {
    const user = await registerUser(db, {
      name: "Wedding Fixture",
      email,
      password: randomUUID(),
    });
    const { token, data } = await startSession(db, {
      id: user.id,
      name: user.name,
      credentialVersion: 0,
    });
    return {
      origin,
      cookie: sessionCookie + "=" + token,
      "content-type": "application/json",
      "x-mmm-request": "1",
      "x-csrf-token": data.csrfToken,
    };
  }
  try {
    const headers = await account(emails[0]);
    const owner = await users.findOne({ normalizedEmail: emails[0] });
    const createdByUserId = owner._id;
    await t.test(
      "reject invalid details, privileged fields and bad CSRF before writing",
      async () => {
        assert.equal(
          (await post({ ...headers, "x-csrf-token": "invalid" })).status,
          403,
        );
        for (const body of [
          { ...fields, weddingDate: "2028-02-31" },
          { ...fields, role: "admin" },
          { ...fields, location: { ...fields.location, internal: true } },
        ]) {
          assert.equal((await post(headers, body)).status, 422);
        }
        assert.equal(await weddings.countDocuments({ createdByUserId }), 0);
      },
    );
    const responses = await Promise.all([post(headers), post(headers)]);
    const stored = await weddings.find({ createdByUserId }).toArray();
    assert.equal(stored.length, 1);
    const weddingId = stored[0]._id;
    const summary = {
      id: weddingId.toString(),
      title: fields.title,
      weddingDate: fields.weddingDate,
      role: "admin",
      state: "active",
    };
    await t.test(
      "one concurrent creation commits all three records and duplicates return 409",
      async () => {
        assert.deepEqual(responses.map((r) => r.status).sort(), [201, 409]);
        assert.deepEqual(await responses.find((r) => r.status === 201).json(), {
          success: true,
          data: summary,
        });
        assert.equal((await post(headers)).status, 409);
        assert.equal(
          await members.countDocuments({ userId: createdByUserId }),
          1,
        );
        const member = await members.findOne({
          userId: createdByUserId,
          weddingId,
        });
        assert.equal(member.role, "admin");
        assert.equal(member.adminSlot, 1);
        assert.equal(await sites.countDocuments({ weddingId }), 1);
        const settings = await sites.findOne({ weddingId });
        assert.equal(settings.publishStatus, "unpublished");
        assert.deepEqual(settings.publicEventIds, []);
        assert.match(settings.slug, /^[a-z0-9-]+$/);
        assert.equal(stored[0].galleryQuota.acceptedCount, 0);
      },
    );
    const other = await account(emails[1]);
    await t.test(
      "return only the current member's wedding details",
      async () => {
        const response = await GET(new Request(endpoint, { headers }));
        assert.equal(response.status, 200);
        assert.equal(response.headers.get("cache-control"), "no-store");
        assert.deepEqual(await response.json(), {
          success: true,
          data: { ...fields, ...summary },
        });
        const unassigned = await GET(
          new Request(endpoint + "?weddingId=" + weddingId, { headers: other }),
        );
        assert.equal(unassigned.status, 404);
      },
    );
    await t.test(
      "normal wedding reads respect lifecycle restrictions for both roles",
      async () => {
        const manager = await users.findOne({ normalizedEmail: emails[1] });
        await members.insertOne({
          weddingId,
          userId: manager._id,
          role: "manager",
          joinedAt: new Date(),
        });
        for (const [state, deadline, expected] of [
          ["active", null, 200],
          ["completed", null, 200],
          ["archived", new Date(Date.now() + 86400000), 200],
          ["archived", new Date(0), 404],
          ["archived", null, 404],
          ["pending_deletion", null, 404],
          ["purging", null, 404],
          ["unknown", null, 404],
        ]) {
          await weddings.updateOne(
            { _id: weddingId },
            {
              $set: {
                "lifecycle.state": state,
                "lifecycle.archiveExpiresAt": deadline,
              },
            },
          );
          for (const actor of [headers, other]) {
            const response = await GET(
              new Request(endpoint, { headers: actor }),
            );
            assert.equal(response.status, expected, state);
            const body = await response.json();
            if (expected === 404) {
              assert.equal(body.error.code, "WEDDING_NOT_FOUND");
              assert.equal(body.data, undefined);
            } else assert.equal(body.data.state, state);
          }
        }
      },
    );
  } finally {
    const ids = await users.distinct("_id", filter);
    const weddingIds = await weddings.distinct("_id", {
      createdByUserId: { $in: ids },
    });
    await sites.deleteMany({ weddingId: { $in: weddingIds } });
    await members.deleteMany({ userId: { $in: ids } });
    await weddings.deleteMany({ _id: { $in: weddingIds } });
    await db.collection("sessions").deleteMany({ userId: { $in: ids } });
    await users.deleteMany(filter);
  }
});
