import test from "node:test";
import assert from "node:assert/strict";
import { Types } from "mongoose";
import { testUri } from "./e2e/database.ts";
import { teamFixture } from "./team-fixture.mjs";
import { removeManager } from "../src/modules/team/services/members.ts";
import { connectDatabase } from "../src/lib/db.ts";
import {
  startSession,
  sessionCookie,
} from "../src/modules/auth/services/session.ts";
import { createWedding } from "../src/modules/wedding/services/wedding.ts";
import { templateModel } from "../src/modules/events/services/ceremony-templates.ts";
import { ceremonyTemplates } from "../src/modules/events/data/ceremony-templates.ts";
import * as list from "../app/api/v1/events/route.ts";
import * as item from "../app/api/v1/events/[eventId]/route.ts";
import * as cancel from "../app/api/v1/events/[eventId]/cancel/route.ts";
import * as calendar from "../app/api/v1/events/calendar/route.ts";
import * as copy from "../app/api/v1/events/from-template/route.ts";
import * as templates from "../app/api/v1/ceremony-templates/route.ts";
import * as template from "../app/api/v1/ceremony-templates/[templateId]/route.ts";

test("wedding event APIs", async (t) => {
  const origin = "http://localhost:3000";
  Object.assign(process.env, {
    NODE_ENV: "test",
    MONGODB_URI: testUri(),
    APP_ORIGINS: origin,
  });
  const db = await connectDatabase();
  const { owner, family, other, fields, weddingId, members } =
    await teamFixture(t, db);
  const events = db.collection("events");
  const Template = await templateModel(db);
  const sampleId = new Types.ObjectId();
  try {
    await createWedding(db, other, fields);
    await members.insertOne({
      userId: new Types.ObjectId(family),
      weddingId,
      role: "manager",
    });
    if (!(await Template.exists({ traditionCode: "telugu" })))
      await Template.create({ ...ceremonyTemplates[0], _id: sampleId });
    const auth = new Map();
    for (const id of [owner, family, other]) {
      const { token, data } = await startSession(db, {
        id,
        name: "Team Fixture",
        credentialVersion: 0,
      });
      auth.set(id, {
        origin,
        cookie: sessionCookie + "=" + token,
        "content-type": "application/json",
        "x-mmm-request": "1",
        "x-csrf-token": data.csrfToken,
      });
    }
    async function call(
      route,
      method,
      expected,
      { actor = owner, id, body, query = "", headers = {} } = {},
    ) {
      const request = new Request(origin + "/api/v1/events" + query, {
        method,
        headers: { ...auth.get(actor), ...headers },
        body: JSON.stringify(body),
      });
      const response = await route[method](request, {
        params: Promise.resolve({ eventId: id, templateId: id }),
      });
      const result = response.status === 204 ? {} : await response.json();
      if (expected)
        assert.equal(
          response.status,
          expected,
          method + " " + response.status + " " + JSON.stringify(result.error),
        );
      return { ...result, status: response.status };
    }
    const schedule = {
      startAt: "2030-05-19T20:00:00+05:30",
      endAt: "2030-05-20T00:00:00+05:30",
      status: "scheduled",
    };
    await t.test("method, session, CSRF and input validation", async () => {
      await call(list, "PUT", 405, { actor: null });
      await call(list, "GET", 401, { actor: null });
      await call(list, "POST", 403, { headers: { "x-csrf-token": "invalid" } });
      await call(list, "POST", 422, { body: { name: "Test", weddingId } });
      await call(list, "POST", 422, {
        body: { name: "Test", ...schedule, endAt: schedule.startAt },
      });
      await call(list, "GET", 422, { query: "?limit=101" });
      await call(calendar, "GET", 422, {
        query: "?from=2030-01-01&to=2031-01-02",
      });
    });
    const all = await call(templates, "GET", 200);
    const { id: templateId } = all.data.find(
      (row) => row.traditionCode === "telugu",
    );
    const { data: definition } = await call(template, "GET", 200, {
      id: templateId,
    });
    const selection = {
      templateId,
      templateVersion: definition.version,
      ceremonyCodes: ["haldi", "wedding"],
    };
    await t.test(
      "template copies are atomic and concurrent repeats conflict",
      async () => {
        await call(copy, "POST", 409, {
          body: {
            ...selection,
            templateVersion: selection.templateVersion + 1,
          },
        });
        await call(copy, "POST", 422, {
          body: { ...selection, ceremonyCodes: ["haldi", "haldi"] },
        });
        await call(copy, "POST", 422, {
          body: { ...selection, ceremonyCodes: ["haldi", "missing"] },
        });
        assert.equal(await events.countDocuments({ weddingId }), 0);
        const pair = await Promise.all(
          [owner, family].map((actor) =>
            call(copy, "POST", null, { actor, body: selection }),
          ),
        );
        assert.deepEqual(pair.map((p) => p.status).sort(), [201, 409]);
        assert.equal(
          await events.countDocuments({ weddingId, status: "draft" }),
          2,
        );
      },
    );
    const {
      data: [draft],
      pagination,
    } = await call(list, "GET", 200, {
      query: "?status=draft&limit=1&sortBy=name",
    });
    assert.equal(pagination.totalItems, 2);
    const { id } = draft;
    assert.equal(draft.version, 0);
    await t.test(
      "same-wedding manager edits, isolation and stale versions",
      async () => {
        await call(item, "GET", 404, { id, actor: other });
        await call(item, "PATCH", 404, {
          id,
          actor: other,
          body: { version: 0, name: "Other" },
        });
        await call(item, "PATCH", 409, {
          id,
          body: { version: 0, status: "completed" },
        });
        const { data } = await call(item, "PATCH", 200, {
          actor: family,
          id,
          body: {
            version: 0,
            ...schedule,
            venue: {
              name: "Hall (A)",
              city: "Bengaluru",
              mapCoordinates: { latitude: 12.97, longitude: 77.59 },
            },
          },
        });
        assert.equal(data.version, 1);
        assert.equal(data.venue.mapCoordinates.latitude, 12.97);
        await call(item, "PATCH", 409, {
          id,
          body: { version: 0, name: "Stale" },
        });
        await call(item, "PATCH", 422, {
          id,
          body: { version: 1, rsvpDeadlineAt: schedule.endAt },
        });
        const response = await call(item, "PATCH", 200, {
          id,
          body: { version: 1, venue: { name: "Garden (B)" } },
        });
        assert.equal(response.data.venue.city, "Bengaluru");
        assert.equal(response.data.venue.mapCoordinates, null);
        assert.equal(
          (await call(list, "GET", 200, { query: "?search=%28B%29" })).data
            .length,
          1,
        );
      },
    );
    await t.test(
      "exclusive midnight, cancellation and guarded deletion",
      async () => {
        const day = (date) =>
          call(calendar, "GET", 200, {
            query: "?from=" + date + "&to=" + date,
          });
        assert.equal((await day("2030-05-19")).data.length, 1);
        assert.equal((await day("2030-05-20")).data.length, 0);
        await call(cancel, "POST", 409, { id, body: { version: 1 } });
        const closed = await call(cancel, "POST", 200, {
          id,
          body: { version: 2 },
        });
        assert.equal(closed.data.status, "canceled");
        assert.equal((await day("2030-05-19")).data.length, 0);
        const remove = (version) => ({
          id,
          headers: { "if-match": JSON.stringify(String(version)) },
        });
        await call(item, "DELETE", 409, remove(2));
        await db
          .collection("website_settings")
          .updateOne(
            { weddingId },
            { $set: { publicEventIds: [new Types.ObjectId(id)] } },
          );
        await call(item, "DELETE", 409, remove(3));
        await db
          .collection("website_settings")
          .updateOne({ weddingId }, { $set: { publicEventIds: [] } });
        await call(item, "DELETE", 204, remove(3));
        await call(item, "GET", 404, { id });
      },
    );
    await t.test(
      "null venues and dated drafts respect list filters",
      async () => {
        const { data } = await call(list, "POST", 201, {
          body: {
            name: "Tentative dinner",
            venue: null,
            startAt: schedule.startAt,
            endAt: schedule.endAt,
          },
        });
        assert.equal(data.venue, undefined);
        const drafts = await call(list, "GET", 200, {
          query: "?status=draft&search=Tentative",
        });
        assert.deepEqual(
          drafts.data.map((row) => row.id),
          [data.id],
        );
        const range = "?from=2030-05-19&to=2030-05-19";
        for (const query of [
          range,
          range + "&status=draft",
          "?from=2030-05-19&status=draft",
          "?to=2030-05-19&status=draft",
        ]) {
          const result = await call(list, "GET", 200, { query });
          assert.deepEqual(result.data, []);
          assert.equal(result.pagination.totalItems, 0);
          assert.equal(result.pagination.totalPages, 0);
          assert.equal(result.pagination.hasNextPage, false);
        }
      },
    );
    await t.test(
      "custom event completion, revoked membership and archives",
      async () => {
        const { data } = await call(list, "POST", 201, {
          body: { ...schedule, name: "Welcome dinner" },
        });
        await call(item, "PATCH", 200, {
          id: data.id,
          body: { version: data.version, status: "completed" },
        });
        await call(cancel, "POST", 409, { id: data.id, body: { version: 1 } });
        // Remove the manager after authorization but before the event write.
        const manager = await members.findOne({ weddingId, role: "manager" });
        const Wedding = db.model("Wedding");
        const original = Wedding.updateOne;
        const guard = t.mock.method(
          Wedding,
          "updateOne",
          async function (...args) {
            guard.mock.restore();
            await removeManager(db, owner, manager._id.toString());
            return original.apply(this, args);
          },
        );
        await call(list, "POST", 403, {
          actor: family,
          body: { name: "Dinner" },
        });
        assert.equal(
          await events.countDocuments({ weddingId, name: "Dinner" }),
          0,
        );
        assert.equal(await members.countDocuments({ _id: manager._id }), 0);
        const state = (state) =>
          db.collection("weddings").updateOne(
            { _id: weddingId },
            {
              $set: {
                "lifecycle.state": state,
                "lifecycle.archiveExpiresAt": new Date(Date.now() + 60000),
              },
            },
          );
        await state("archived");
        await call(item, "GET", 200, { id: data.id });
        await call(list, "POST", 403, { body: { name: "Dinner" } });
        await state("pending_deletion");
        await call(list, "GET", 404);
      },
    );
  } finally {
    await events.deleteMany({ weddingId });
    await Template.deleteOne({ _id: sampleId });
  }
});
