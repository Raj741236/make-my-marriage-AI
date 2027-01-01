import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { registerUser } from "../src/modules/auth/services/credentials.ts";
import { createWedding } from "../src/modules/wedding/services/wedding.ts";
export async function teamFixture(t, db) {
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
      await db.collection("sessions").deleteMany({ userId: { $in: ids } });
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

  return {
    owner,
    partner,
    family,
    other,
    fields,
    emails,
    members,
    invites,
    weddingId,
  };
}
