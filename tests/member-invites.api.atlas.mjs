import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";
import nodemailer from "nodemailer";
import { testUri } from "./e2e/database.ts";
import { teamFixture } from "./team-fixture.mjs";
import { connectDatabase } from "../src/lib/db.ts";
import {
  startSession,
  sessionCookie,
} from "../src/modules/auth/services/session.ts";
import { createWedding } from "../src/modules/wedding/services/wedding.ts";
import {
  memberInvitesHandler,
  manageInvitation,
} from "../src/modules/team/member-invites-api.ts";
import {
  operationHandler,
  partnerInviteHandler,
} from "../src/modules/team/partner-invite-api.ts";
import { changeInvitation } from "../src/modules/team/services/invitations.ts";

test("family invitation management with Atlas and simulated SMTP", async (t) => {
  const origin = "http://localhost:3000";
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
  const { owner, partner, family, other, emails, fields, invites, weddingId } =
    await teamFixture(t, db);
  await createWedding(db, other, fields);
  const headers = new Map();
  for (const id of [owner, partner, family, other]) {
    const { token, data } = await startSession(db, {
      id,
      name: "Test",
      credentialVersion: 0,
    });
    headers.set(id, {
      origin,
      cookie: sessionCookie + "=" + token,
      "content-type": "application/json",
      "x-mmm-request": "1",
      "x-csrf-token": data.csrfToken,
    });
  }
  const tasks = [],
    mail = [];
  const schedule = (work) => tasks.push(work);
  const send = t.mock.fn(async (message) => mail.push(message));
  const verify = t.mock.fn(async () => {});
  t.mock.method(nodemailer, "createTransport", () => ({
    verify,
    sendMail: send,
  }));
  const members = memberInvitesHandler(schedule);
  const request = (actor, body, path = "member-invites") =>
    new Request(origin + "/api/v1/" + path, {
      method: body ? "POST" : "GET",
      headers: headers.get(actor),
      body: JSON.stringify(body),
    });
  const post = (actor, email) =>
    members(request(actor, { inviteeName: "Team <Member>", email }));
  const manage = (actor, type, { id, tokenVersion }) =>
    manageInvitation(request(actor, { tokenVersion }), id, { type, schedule });
  const status = (actor, { operationId }) =>
    operationHandler(request(actor), operationId);
  const list = async (actor, filter = "") =>
    (
      await (
        await members(request(actor, undefined, "member-invites" + filter))
      ).json()
    ).data;
  const accept = (actor, token) =>
    changeInvitation(db, actor, { type: "claim", token });
  const token = () => mail.at(-1).text.match(/#token=([\w-]{43})/)[1];
  const queued = async (pending) => {
    const response = await pending;
    assert.equal(response.status, 202);
    const { data } = await response.json();
    await tasks.shift()();
    return data;
  };
  const age = ({ operationId }) =>
    invites.updateOne(
      { weddingId, "delivery.operationId": operationId },
      { $set: { "delivery.queuedAt": new Date(Date.now() - 61000) } },
    );
  await t.test(
    "partner resend retains admin template and revokes the old link",
    async () => {
      const first = await queued(
        partnerInviteHandler(schedule)(
          request(
            owner,
            { inviteeName: "Partner", email: emails[1] },
            "wedding/partner-invite",
          ),
        ),
      );
      const old = token();
      await age(first);
      const next = await queued(manage(owner, "resend", first));
      assert.equal(next.intendedRole, "admin");
      assert.match(mail.at(-1).text, /as an admin/);
      await assert.rejects(accept(partner, old), {
        code: "INVITE_UNAVAILABLE",
      });
      assert.equal((await accept(partner, token())).status, "approved");
    },
  );
  await t.test(
    "both admins can manage family invitations with versioned links",
    async () => {
      const first = await queued(post(partner, emails[2]));
      const another = await queued(
        post(partner, randomUUID() + "@example.com"),
      );
      assert.equal((await list(owner)).counts.invited, 2);
      assert.equal((await manage(owner, "cancel", another)).status, 200);
      assert.equal(first.intendedRole, "manager");
      assert.match(mail.at(-1).text, /admin to approve/);
      assert.ok(mail.at(-1).html.includes("Team &lt;Member&gt;"));
      assert.equal((await post(owner, emails[2])).status, 409);
      const calls = verify.mock.callCount();
      verify.mock.mockImplementationOnce(async () => {
        throw Error("SMTP unavailable");
      });
      const cooldown = await manage(owner, "resend", first);
      assert.equal(cooldown.status, 429);
      assert.ok(Number(cooldown.headers.get("retry-after")) > 0);
      assert.equal((await manage(owner, "resend", another)).status, 410);
      assert.equal(verify.mock.callCount(), calls);
      assert.equal((await manage(other, "cancel", first)).status, 410);
      assert.equal((await list(other)).invitations.length, 0);
      await age(first);
      const offline = await manage(owner, "resend", first);
      assert.equal(offline.status, 503);
      assert.equal((await offline.json()).error.code, "MAIL_UNAVAILABLE");
      assert.equal(verify.mock.callCount(), calls + 1);
      assert.equal(tasks.length, 0);
      const second = await queued(manage(owner, "resend", first));
      assert.equal(second.tokenVersion, first.tokenVersion + 1);
      verify.mock.mockImplementation(async () => {
        throw Error("SMTP unavailable");
      });
      assert.equal((await manage(owner, "resend", first)).status, 409);
      assert.equal(verify.mock.callCount(), calls + 2);
      verify.mock.mockImplementation(async () => {});
      assert.equal((await status(partner, second)).status, 404);
      assert.equal(
        (await (await status(owner, second)).json()).data.type,
        "family_invite",
      );
      assert.equal((await manage(partner, "cancel", first)).status, 409);
      const result = await list(partner, "?status=invited");
      assert.equal(result.invitations.length, 1);
      assert.equal(result.invitations[0].deliveryStatus, "succeeded");
      assert.doesNotMatch(
        JSON.stringify(result),
        /tokenDigest|operationId|#token=/,
      );
      assert.equal((await accept(family, token())).status, "pending_approval");
      assert.equal((await manage(owner, "cancel", second)).status, 410);
      assert.deepEqual((await list(owner, "?status=invited")).counts, {
        invited: 0,
        pendingApproval: 1,
      });
      await changeInvitation(db, owner, {
        type: "approve",
        inviteId: second.id,
        tokenVersion: second.tokenVersion,
      });
      assert.equal((await members(request(family))).status, 403);
      assert.equal((await post(family, emails[3])).status, 403);
    },
  );
  await t.test(
    "queued cancellation, expiry, failed delivery and shared resend quota",
    async () => {
      const email = randomUUID() + "@example.com";
      const { data } = await (await post(owner, email)).json();
      assert.equal((await manage(partner, "resend", data)).status, 409);
      assert.equal((await manage(partner, "cancel", data)).status, 200);
      const before = mail.length;
      await tasks.shift()();
      assert.equal(mail.length, before);
      send.mock.mockImplementationOnce(async () => {
        throw Error("unavailable");
      });
      await queued(post(owner, email));
      assert.equal(
        (await list(owner, "?status=canceled")).invitations.find(
          (row) => row.email === email,
        ).deliveryStatus,
        "failed",
      );
      let current = await queued(post(owner, email));
      for (const actor of [partner, owner, partner]) {
        await age(current);
        current = await queued(manage(actor, "resend", current));
      }
      await age(current);
      assert.equal((await manage(owner, "resend", current)).status, 429);
      await invites.updateOne(
        { weddingId, email },
        { $set: { expiresAt: new Date(0) } },
      );
      const expired = await list(owner, "?status=expired");
      assert.equal(expired.invitations.length, 1);
      assert.equal(expired.counts.invited, 0);
      assert.equal(
        (
          await members(
            request(owner, undefined, "member-invites?status=bogus"),
          )
        ).status,
        422,
      );
    },
  );
});
