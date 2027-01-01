import assert from "node:assert/strict";
import test from "node:test";
import { testUri } from "./e2e/database.ts";
import { teamFixture } from "./team-fixture.mjs";
import { connectDatabase } from "../src/lib/db.ts";
import {
  sessionCookie,
  startSession,
} from "../src/modules/auth/services/session.ts";
import { createWedding } from "../src/modules/wedding/services/wedding.ts";
import { changeInvitation } from "../src/modules/team/services/invitations.ts";
import { GET as list } from "../app/api/v1/members/route.ts";
import { DELETE as remove } from "../app/api/v1/members/[membershipId]/route.ts";
import { POST as approve } from "../app/api/v1/member-invites/[inviteId]/approve/route.ts";
import { POST as reject } from "../app/api/v1/member-invites/[inviteId]/reject/route.ts";
import { GET as wedding } from "../app/api/v1/wedding/route.ts";
import { GET as status } from "../app/api/v1/member-invites/me/route.ts";

test("member APIs with isolated Atlas accounts", async (t) => {
  const origin = "http://localhost:3000";
  Object.assign(process.env, {
    NODE_ENV: "test",
    MONGODB_URI: testUri(),
    APP_ORIGINS: origin,
  });
  const db = await connectDatabase();
  const { owner, partner, family, other, fields, emails, weddingId, members } =
    await teamFixture(t, db);
  await createWedding(db, other, fields);
  const auth = new Map();
  for (const id of [owner, partner, family, other]) {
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
  function request(actor, method = "GET", body, extra = {}) {
    return new Request(origin + "/api/v1/members", {
      method,
      headers: { ...auth.get(actor), ...extra },
      body: JSON.stringify(body),
    });
  }
  const decide = (handler, actor, link, extra) =>
    handler(
      request(actor, "POST", { tokenVersion: link.tokenVersion }, extra),
      { params: Promise.resolve({ inviteId: link.id }) },
    );
  const drop = (actor, membershipId, extra) =>
    remove(request(actor, "DELETE", undefined, extra), {
      params: Promise.resolve({ membershipId }),
    });
  async function roster(actor) {
    const response = await list(request(actor));
    assert.equal(response.status, 200);
    return (await response.json()).data.members;
  }
  async function join(actor = family) {
    const link = await changeInvitation(db, owner, {
      type: actor === partner ? "invitePartner" : "inviteFamily",
      input: {
        inviteeName: "Test Invitee",
        email: emails[actor === partner ? 1 : 2],
      },
    });
    await changeInvitation(db, actor, { type: "claim", token: link.token });
    return link;
  }
  await join(partner);
  const first = await join();
  await t.test(
    "only same-wedding admins can decide a pending request",
    async () => {
      assert.equal((await list(request())).status, 401);
      assert.equal((await list(request(owner, "POST"))).status, 405);
      assert.equal((await list(request(family))).status, 403);
      assert.equal(
        (await decide(approve, owner, first, { "x-csrf-token": "invalid" }))
          .status,
        403,
      );
      assert.equal((await decide(approve, other, first)).status, 410);
      assert.equal(
        (await decide(approve, owner, { ...first, tokenVersion: 0 })).status,
        422,
      );
      assert.equal((await decide(reject, partner, first)).status, 200);
      assert.equal(
        (await (await status(request(family))).json()).data.state,
        "rejected",
      );
      assert.equal((await wedding(request(family))).status, 404);
    },
  );
  const second = await join();
  await t.test(
    "approval requires the latest version and immediately grants manager access",
    async () => {
      assert.equal((await decide(approve, owner, first)).status, 409);
      assert.equal((await decide(approve, partner, second)).status, 200);
      assert.equal((await decide(approve, owner, second)).status, 410);
      assert.equal(
        (await (await wedding(request(family))).json()).data.role,
        "manager",
      );
      const rows = await roster(family);
      assert.deepEqual(
        rows.map((m) => m.role),
        ["admin", "admin", "manager"],
      );
      assert.equal(rows[0].isCreator, true);
      assert.equal(rows[2].isCurrentUser, true);
      assert.ok(rows.every((m) => !("email" in m) && !("userId" in m)));
      assert.equal((await roster(other)).length, 1);
      assert.equal((await decide(reject, family, second)).status, 403);
      assert.equal((await decide(approve, family, second)).status, 403);
    },
  );
  const [creator, coadmin, manager] = await roster(owner);
  await t.test(
    "removal protects administrators, other weddings and account access",
    async () => {
      assert.equal(manager.email, emails[2]);
      assert.equal((await drop(owner, coadmin.id)).status, 403);
      assert.equal((await drop(partner, creator.id)).status, 403);
      assert.equal((await drop(owner, creator.id)).status, 403);
      assert.equal((await drop(family, manager.id)).status, 403);
      assert.equal((await drop(other, manager.id)).status, 404);
      assert.equal(
        (await drop(owner, manager.id, { "x-csrf-token": "invalid" })).status,
        403,
      );
    },
  );
  await t.test(
    "removal between authorization and roster retrieval denies the in-flight request",
    async (t) => {
      const Membership = db.model("Membership");
      const find = Membership.find.bind(Membership);
      const profiles = t.mock.method(db.model("User"), "find");
      // Let authorization finish, then commit removal before the roster query executes.
      let removed;
      t.mock.method(
        Membership,
        "find",
        (...args) => {
          const query = find(...args);
          const exec = query.exec.bind(query);
          query.exec = async () => {
            removed = await drop(partner, manager.id);
            return exec();
          };
          return query;
        },
        { times: 1 },
      );
      const overlapping = await list(request(family));
      assert.equal(removed.status, 204);
      assert.equal(await removed.text(), "");
      assert.equal(overlapping.status, 403);
      assert.equal((await overlapping.json()).error.code, "MEMBER_FORBIDDEN");
      assert.equal(profiles.mock.callCount(), 0);
      assert.equal((await list(request(family))).status, 403);
      assert.equal((await wedding(request(family))).status, 404);
      assert.equal(
        (await (await status(request(family))).json()).data.state,
        "none",
      );
      assert.equal((await roster(owner)).length, 2);
    },
  );
  await t.test(
    "rejoining creates a new membership and protects it from stale removal",
    async () => {
      const fresh = await join();
      assert.equal((await decide(approve, owner, fresh)).status, 200);
      assert.equal((await drop(owner, manager.id)).status, 404);
      const current = (await roster(owner))[2];
      assert.notEqual(current.id, manager.id);
      await db
        .collection("weddings")
        .updateOne(
          { _id: weddingId },
          { $set: { "lifecycle.state": "pending_deletion" } },
        );
      assert.equal((await drop(owner, current.id)).status, 404);
      assert.equal((await list(request(family))).status, 404);
      await db
        .collection("weddings")
        .updateOne(
          { _id: weddingId },
          { $set: { "lifecycle.state": "active" } },
        );
      assert.equal((await drop(owner, current.id)).status, 204);
    },
  );
  await t.test(
    "concurrent approval and rejection produce one decision",
    async () => {
      const fresh = await join();
      const results = await Promise.all([
        decide(approve, owner, fresh),
        decide(reject, partner, fresh),
      ]);
      assert.deepEqual(results.map((r) => r.status).sort(), [200, 410]);
      const approved = results[0].status === 200;
      assert.equal(
        await members.countDocuments({ weddingId, role: "manager" }),
        approved ? 1 : 0,
      );
      assert.equal(
        (await (await status(request(family))).json()).data.state,
        approved ? "approved" : "rejected",
      );
    },
  );
});
