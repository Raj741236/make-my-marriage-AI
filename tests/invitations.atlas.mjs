import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID, createHash } from "node:crypto";
import mongoose from "mongoose";
import { testUri } from "./e2e/database.ts";
import { registerUser } from "../src/modules/auth/services/credentials.ts";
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
  assert.equal(db.name, "mmm_test");
  const emails = Array.from({ length: 4 }, () => randomUUID() + "@example.com");
  const users = db.collection("users"),
    members = db.collection("memberships"),
    invites = db.collection("member_invites");
  const accounts = { normalizedEmail: { $in: emails } };
  assert.equal(await users.countDocuments(accounts), 0);
  t.after(async () => {
    try {
      const ids = await users.distinct("_id", accounts);
      const owned = { createdByUserId: { $in: ids } };
      const weddingId = {
        $in: await db.collection("weddings").distinct("_id", owned),
      };
      await invites.deleteMany({ weddingId });
      await members.deleteMany({ weddingId });
      await db.collection("website_settings").deleteMany({ weddingId });
      await db.collection("weddings").deleteMany(owned);
      await users.deleteMany(accounts);
      assert.equal(await invites.countDocuments({ weddingId }), 0);
      assert.equal(await users.countDocuments(accounts), 0);
    } finally {
      await db.close();
    }
  });
  const ids = [];
  for (const email of emails)
    ids.push(
      (
        await registerUser(db, {
          name: "Team Fixture",
          email,
          password: randomUUID(),
        })
      ).id,
    );
  const [owner, partner, family, other] = ids;
  const fields = {
    title: "Test wedding",
    brideName: "Priya",
    groomName: "Rahul",
    weddingDate: "2028-05-20",
    timezone: "Asia/Kolkata",
    location: { country: "India", state: "Karnataka", city: "Bengaluru" },
    traditionCode: "telugu",
  };
  const weddingId = new mongoose.Types.ObjectId(
    (await createWedding(db, owner, fields)).id,
  );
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
      await createWedding(db, other, fields);
      await assert.rejects(act("approve", link), {
        code: "WEDDING_ALREADY_EXISTS",
      });
      await assert.rejects(act("reject", link, other), unavailable);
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
