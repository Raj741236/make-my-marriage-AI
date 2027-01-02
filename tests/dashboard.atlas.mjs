import test from "node:test";
import assert from "node:assert/strict";
import { Types } from "mongoose";
import { testUri } from "./e2e/database.ts";
import { teamFixture } from "./team-fixture.mjs";
import { connectDatabase } from "../src/lib/db.ts";
import {
  startSession,
  sessionCookie,
} from "../src/modules/auth/services/session.ts";
import { createWedding } from "../src/modules/wedding/services/wedding.ts";
import { withEvents } from "../src/modules/events/services/event-access.ts";
import { dashboardSummary } from "../src/modules/dashboard/services/dashboard-summary.ts";
import { GET } from "../app/api/v1/dashboard/summary/route.ts";

test("Dashboard boundaries, ordering, membership and wedding isolation", async (t) => {
  Object.assign(process.env, { NODE_ENV: "test", MONGODB_URI: testUri() });
  const db = await connectDatabase();
  const { owner, family, other, fields, weddingId, members } =
    await teamFixture(t, db);
  const events = db.collection("events");
  const url = "http://localhost:3000/api/v1/dashboard/summary";
  async function read(id, expected) {
    const { token } = await startSession(db, {
      id,
      name: "Team Fixture",
      credentialVersion: 0,
    });
    return GET(
      new Request(url, {
        headers: {
          cookie: sessionCookie + "=" + token,
          ...(expected ? { "x-wedding-id": expected } : {}),
        },
      }),
    );
  }
  try {
    assert.equal((await GET(new Request(url))).status, 401);
    assert.equal((await (await read(owner)).json()).data.events.total, 0);
    await createWedding(db, other, fields);
    await members.insertOne({
      userId: new Types.ObjectId(family),
      weddingId,
      role: "manager",
    });
    const now = new Date("2030-05-19T18:30:00Z");
    const at = (hours) => new Date(now.getTime() + hours * 3600000);
    await events.insertMany(
      [4, 1, 3, 2, 0, -1]
        .map((h) => ({
          weddingId,
          name: "Event " + h,
          status: "scheduled",
          startAt: at(h),
          endAt: at(h + 1),
        }))
        .concat(
          ["draft", "completed", "canceled"].map((status) => ({
            weddingId,
            name: status,
            status,
            startAt: at(1),
            endAt: at(2),
          })),
        ),
    );
    const result = await withEvents(
      db,
      owner,
      String(weddingId),
      false,
      (scope) => dashboardSummary(scope, now),
    );
    assert.deepEqual(result.events, {
      total: 9,
      upcoming: 4,
      ongoing: 1,
      past: 1,
      draft: 1,
      completed: 1,
      canceled: 1,
    });
    assert.deepEqual(
      result.upcomingEvents.map((e) => e.name),
      ["Event 1", "Event 2", "Event 3"],
    );
    assert.equal(result.ongoingEvents[0].name, "Event 0");
    assert.deepEqual(result.nextChangeAt, at(1));
    assert.equal((await (await read(family)).json()).data.events.total, 9);
    assert.equal((await (await read(other)).json()).data.events.total, 0);
    assert.equal((await read(other, String(weddingId))).status, 403);
    await db
      .collection("weddings")
      .updateOne(
        { _id: weddingId },
        { $set: { "lifecycle.state": "purging" } },
      );
    assert.equal((await read(owner)).status, 404);
  } finally {
    await events.deleteMany({ weddingId });
  }
});
