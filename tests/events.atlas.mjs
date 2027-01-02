import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { testUri } from "./e2e/database.ts";
import { ready } from "../src/lib/ready-model.ts";
import { eventSchema } from "../src/modules/events/models/event.model.ts";
import {
  activeTemplates,
  seedCeremonies,
  templateModel,
} from "../src/modules/events/services/ceremony-templates.ts";
import { ceremonyTemplates } from "../src/modules/events/data/ceremony-templates.ts";
import { weddingTime } from "../src/modules/events/schemas/event.ts";
import { blank, schema, status } from "../src/modules/events/model.ts";

const input = {
  weddingId: new mongoose.Types.ObjectId(),
  createdByUserId: new mongoose.Types.ObjectId(),
  timezone: "Asia/Kolkata",
  name: "Haldi Ceremony",
};
const startAt = weddingTime("2030-05-19", "20:00");
const endAt = weddingTime("2030-05-20", "00:00");
const scheduled = {
  ...input,
  status: "scheduled",
  startAt,
  endAt,
  rsvpDeadlineAt: startAt,
};

test("preview accepts overnight schedules and excludes the exact end", () => {
  const fields = schema.parse({
    ...blank(input.name),
    date: "2030-05-19",
    start: "20:00",
    endDate: "2030-05-20",
    end: "00:00",
    draft: false,
  });
  assert.equal(status(fields, +endAt - 1), "Ongoing");
  assert.equal(status(fields, +endAt), "Past");
  assert.equal(
    schema.safeParse({ ...fields, draft: true, end: "", endDate: "2030-05-18" })
      .success,
    false,
  );
  assert.equal(
    schema.safeParse({ ...fields, deadline: "2030-05-19T20:01" }).success,
    false,
  );
});

test("Atlas event models", async (t) => {
  const db = await mongoose
    .createConnection(testUri(), { serverSelectionTimeoutMS: 10000 })
    .asPromise();
  t.after(() => db.close());
  assert.equal(db.name, "mmm_test");
  const Template = await templateModel(db);
  const Event = await ready(db, "Event", eventSchema);
  const session = await db.startSession();
  session.startTransaction();
  try {
    await t.test(
      "six active traditions, unique index and repeatable seed",
      async () => {
        assert.ok(
          (await Template.listIndexes()).some(
            (i) => i.unique && i.key.traditionCode,
          ),
        );
        await seedCeremonies(db, session);
        assert.equal((await activeTemplates(db, session)).length, 6);
        assert.deepEqual(await seedCeremonies(db, session), {
          created: 0,
          updated: 0,
          unchanged: 6,
        });
        const definition = ceremonyTemplates[0];
        const first = definition.ceremonies[0];
        for (const duplicate of [
          { ...first, displayOrder: 2 },
          { ...first, code: "other" },
        ]) {
          await assert.rejects(
            new Template({
              ...definition,
              ceremonies: [first, duplicate],
            }).validate(),
            /unique codes/,
          );
        }
      },
    );
    await t.test(
      "template revision leaves a wedding draft unchanged",
      async () => {
        const template = await Template.findOne({
          traditionCode: "telugu",
        }).session(session);
        const version = template.version;
        const item = template.ceremonies.find((c) => c.code === "haldi");
        const draft = await new Event({
          ...input,
          name: item.name,
          templateId: template._id,
          templateCeremonyCode: item.code,
        }).save({ session });
        item.name = "Revised suggestion";
        template.isActive = false;
        await template.save({ session });
        assert.equal((await activeTemplates(db, session)).length, 5);
        assert.equal(
          (await Event.findById(draft.id).session(session)).name,
          input.name,
        );
        assert.equal((await seedCeremonies(db, session)).updated, 1);
        assert.equal(
          (await Template.findById(template.id).session(session)).version,
          version + 1,
        );
        assert.equal(
          (await Event.findById(draft.id).session(session)).status,
          "draft",
        );
      },
    );
    await t.test("overnight UTC storage and stale edits", async () => {
      const event = await new Event(scheduled).save({ session });
      assert.equal(event.startAt.toISOString(), "2030-05-19T14:30:00.000Z");
      const stale = await Event.findById(event.id).session(session);
      event.name = "Updated";
      await event.save({ session });
      stale.name = "Conflicting change";
      await assert.rejects(stale.save({ session }), { name: "VersionError" });
      await assert.rejects(
        Event.updateOne(
          { _id: event.id },
          { endAt: startAt },
          { session },
        ).exec(),
        /document.save/,
      );
    });
    await t.test(
      "projected saves require schedule, lifecycle, source and version fields",
      async () => {
        const event = await new Event(scheduled).save({ session });
        for (const projection of [
          "-rsvpDeadlineAt",
          "-version",
          "-canceledAt",
          "-templateId",
          "name status startAt endAt version",
        ]) {
          const partial = await Event.findById(event.id)
            .select(projection)
            .session(session);
          if (projection === "-rsvpDeadlineAt") {
            partial.startAt = new Date(+startAt - 60000);
          } else {
            partial.name = "Edited without required fields";
          }
          await assert.rejects(
            partial.save({ session }),
            /Reload the complete event/,
          );
        }
        const stored = await Event.findById(event.id).session(session);
        assert.deepEqual(stored.startAt, startAt);
        assert.equal(stored.name, event.name);
        assert.equal(stored.version, event.version);
        stored.startAt = new Date(+startAt - 60000);
        await assert.rejects(stored.save({ session }), /deadline/);
      },
    );
    await t.test(
      "bulk updates and replacements leave schedule and version intact",
      async () => {
        const event = await new Event(scheduled).save({ session });
        const filter = { _id: event._id };
        const update = { $set: { endAt: new Date(+startAt - 1) } };
        for (const operation of [
          { updateOne: { filter, update } },
          { updateMany: { filter, update } },
          {
            replaceOne: {
              filter,
              replacement: { ...scheduled, name: "Replacement" },
            },
          },
        ]) {
          await assert.rejects(
            Event.bulkWrite([operation], { session }),
            /document\.save/,
          );
        }
        const stored = await Event.findById(event.id).session(session);
        assert.deepEqual(stored.endAt, endAt);
        assert.equal(stored.name, event.name);
        assert.equal(stored.version, event.version);
      },
    );
    await t.test(
      "invalid schedules, ownership and source references are rejected",
      async () => {
        for (const change of [
          { startAt: undefined },
          { endAt: startAt },
          { endAt: new Date(+startAt - 1) },
          { rsvpDeadlineAt: new Date(+startAt + 1) },
          { weddingId: undefined },
          { templateId: new mongoose.Types.ObjectId() },
          { status: "canceled" },
        ]) {
          await assert.rejects(
            new Event({ ...scheduled, ...change }).validate(),
            { name: "ValidationError" },
          );
        }
      },
    );
  } finally {
    try {
      if (session.inTransaction()) await session.abortTransaction();
    } finally {
      await session.endSession();
    }
  }
  assert.equal(await Event.countDocuments({ weddingId: input.weddingId }), 0);
});
