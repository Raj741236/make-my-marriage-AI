import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { teamFixture } from "./team-fixture.mjs";
import mongoose from "mongoose";
import { testUri } from "./e2e/database.ts";
import { createWedding } from "../src/modules/wedding/services/wedding.ts";
import {
  changeInvitation,
  invitationStatus,
} from "../src/modules/team/services/invitations.ts";
import { invitationLifetimeMs } from "../src/modules/team/schemas/invitation.ts";

test("invitation transactions on dedicated Atlas test data", async (t) => {
  const db = await mongoose
    .createConnection(testUri(), { serverSelectionTimeoutMS: 10000 })
    .asPromise();
  const {
    owner,
    partner,
    family,
    other,
    fields,
    emails,
    members,
    invites,
    weddingId,
  } = await teamFixture(t, db);
  const run = (actor, action) => changeInvitation(db, actor, action);
  const invite = (email, type = "inviteFamily") =>
    run(owner, { type, input: { inviteeName: " Team Member ", email } });
  const claim = (actor, token) => run(actor, { type: "claim", token });
  const act = (type, { id, tokenVersion }, actor = owner) =>
    run(actor, { type, inviteId: id, tokenVersion });
  const stale = { code: "INVITE_CONFLICT", status: 409 };
  const unavailable = { code: "INVITE_UNAVAILABLE" };
  const conflict = { code: "INVITE_CONFLICT" };

  await t.test(
    "single partner slot, matching email and single-use concurrent claims",
    async () => {
      const link = await invite(emails[1].toUpperCase(), "invitePartner");
      const stored = await invites.findOne({
        weddingId,
        normalizedEmail: emails[1],
      });
      assert.equal(
        stored.tokenDigest,
        createHash("sha256").update(link.token).digest("hex"),
      );
      assert.ok(!JSON.stringify(stored).includes(link.token));
      assert.ok(!JSON.stringify(link).includes(link.token));
      assert.equal(invitationStatus(stored, stored.expiresAt), "expired");
      assert.ok(
        Math.abs(stored.expiresAt - stored.createdAt - invitationLifetimeMs) <
          5000,
      );
      await assert.rejects(invite(emails[2], "invitePartner"), conflict);
      await assert.rejects(claim(other, link.token), {
        code: "INVITE_FORBIDDEN",
      });
      const claims = await Promise.allSettled([
        claim(partner, link.token),
        claim(partner, link.token),
      ]);
      assert.equal(
        claims.filter((r) => r.value?.status === "approved").length,
        1,
      );
      assert.equal(
        claims.find((r) => r.status === "rejected").reason.code,
        unavailable.code,
      );
      assert.equal(
        (await members.findOne({ weddingId, adminSlot: 2 })).userId.toString(),
        partner,
      );
      await assert.rejects(invite(emails[2], "invitePartner"), conflict);
    },
  );

  await t.test(
    "rotation, cancel, expiry and reinvitation keep a single current record",
    async () => {
      const link = await invite(emails[2]);
      await assert.rejects(invite(emails[2].toUpperCase()), conflict);
      const next = await act("resend", link);
      await assert.rejects(claim(family, link.token), unavailable);
      assert.equal(next.tokenVersion, link.tokenVersion + 1);
      await assert.rejects(act("cancel", link), stale);
      await act("cancel", next);
      await assert.rejects(claim(family, next.token), unavailable);
      const fresh = await invite(emails[2]);
      assert.equal(fresh.id, next.id);
      assert.equal(fresh.tokenVersion, next.tokenVersion + 1);
      await assert.rejects(act("cancel", next), stale);
      await assert.rejects(act("resend", next), stale);
      await assert.rejects(run(owner, { type: "cancel", inviteId: fresh.id }), {
        code: "VALIDATION_ERROR",
        status: 422,
      });
      const filter = { weddingId, email: emails[2] };
      assert.equal((await invites.findOne(filter)).status, "invited");
      await invites.updateOne(filter, { $set: { expiresAt: new Date(0) } });
      assert.equal(invitationStatus(await invites.findOne(filter)), "expired");
      await assert.rejects(claim(family, fresh.token), unavailable);
      await assert.rejects(act("resend", fresh), unavailable);
      assert.equal(await invites.countDocuments(filter), 1);
      assert.equal((await invites.findOne(filter)).tokenVersion, 3);
    },
  );

  await t.test(
    "family approval is explicit, survives link expiry and cannot be delegated to managers",
    async () => {
      const link = await invite(emails[2]);
      assert.equal(
        (await claim(family, link.token)).status,
        "pending_approval",
      );
      assert.equal(
        await members.countDocuments({ weddingId, role: "manager" }),
        0,
      );
      await assert.rejects(act("approve", link, family), {
        code: "INVITE_FORBIDDEN",
      });
      await assert.rejects(act("cancel", link), unavailable);
      await act("reject", link);
      await assert.rejects(act("approve", link), unavailable);
      const fresh = await invite(emails[2]);
      await claim(family, fresh.token);
      await assert.rejects(act("approve", link), stale);
      await assert.rejects(act("reject", link), stale);
      await invites.updateOne(
        { weddingId, email: emails[2] },
        { $set: { expiresAt: new Date(0) } },
      );
      await act("approve", fresh, partner);
      assert.equal(
        await members.countDocuments({ weddingId, role: "manager" }),
        1,
      );
      await assert.rejects(act("approve", fresh), unavailable);
      await assert.rejects(act("resend", fresh, family), {
        code: "INVITE_FORBIDDEN",
      });
    },
  );

  await t.test(
    "approval rechecks membership and archived workspaces block changes",
    async () => {
      const link = await invite(emails[3]);
      await claim(other, link.token);
      await assert.rejects(createWedding(db, other, fields), {
        code: "INVITE_PENDING",
        status: 409,
      });
      // Simulate a legacy conflicting membership without bypassing creation checks in the service.
      await members.insertOne({
        userId: new mongoose.Types.ObjectId(other),
        weddingId,
        role: "manager",
      });
      await assert.rejects(act("approve", link), {
        code: "WEDDING_ALREADY_EXISTS",
      });
      await assert.rejects(act("reject", link, other), {
        code: "INVITE_FORBIDDEN",
      });
      await db
        .collection("weddings")
        .updateOne(
          { _id: weddingId },
          { $set: { "lifecycle.state": "archived" } },
        );
      await assert.rejects(act("reject", link), unavailable);
      assert.equal(
        (await invites.findOne({ weddingId, email: emails[3] })).status,
        "pending_approval",
      );
    },
  );
});

test("concurrent family claim and wedding creation commit only one outcome", async (t) => {
  const db = await mongoose.createConnection(testUri()).asPromise();
  const { owner, family, fields, emails, invites, members } = await teamFixture(
    t,
    db,
  );
  const link = await changeInvitation(db, owner, {
    type: "inviteFamily",
    input: { inviteeName: "Family Member", email: emails[2] },
  });
  const userId = new mongoose.Types.ObjectId(family);
  // Pin both initial snapshots before either write. Driver retries run freely.
  const transaction = db.transaction.bind(db);
  const barrier = Promise.withResolvers();
  let started = 0;
  t.mock.method(db, "transaction", (work, options) =>
    transaction(async (session) => {
      if (started < 2) {
        await db
          .collection("users")
          .findOne({ _id: userId }, { session, projection: { _id: 1 } });
        if (++started === 2) barrier.resolve();
        await barrier.promise;
      }
      return work(session);
    }, options),
  );
  const [claim, create] = await Promise.allSettled([
    changeInvitation(db, family, { type: "claim", token: link.token }),
    createWedding(db, family, fields),
  ]);
  assert.equal(started, 2);
  const pending = await invites.countDocuments({
    claimedByUserId: userId,
    status: "pending_approval",
  });
  const joined = await members.countDocuments({ userId });
  if (claim.status === "fulfilled") {
    assert.equal(claim.value.status, "pending_approval");
    assert.equal(create.reason?.code, "INVITE_PENDING");
    assert.deepEqual([pending, joined], [1, 0]);
  } else {
    assert.equal(claim.reason.code, "WEDDING_ALREADY_EXISTS");
    assert.equal(create.status, "fulfilled");
    assert.deepEqual([pending, joined], [0, 1]);
  }
});
