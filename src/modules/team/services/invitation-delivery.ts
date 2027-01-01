import { setTimeout as delay } from "node:timers/promises";
import type { Connection } from "mongoose";
import { ApiError } from "../../../lib/api/errors.ts";
import { prepareInvitationMail } from "../../../lib/email/delivery.ts";
import { ready } from "../../../lib/ready-model.ts";
import { membershipSchema } from "../../wedding/models/membership.model.ts";
import { weddingModelSchema } from "../../wedding/models/wedding.model.ts";
import { getWedding } from "../../wedding/services/wedding.ts";
import { memberInviteSchema } from "../models/member-invite.model.ts";
import { deliveryTimeoutMs } from "../schemas/invitation.ts";
import {
  changeInvitation,
  checkResendEligibility,
  invitationStatus,
  type SendAction,
} from "./invitations.ts";

export type Schedule = (work: () => Promise<void>) => void;

function deliveryState(
  delivery: { status: string; queuedAt: Date },
  now: Date,
) {
  return ["queued", "running"].includes(delivery.status) &&
    delivery.queuedAt.getTime() + deliveryTimeoutMs <= now.getTime()
    ? "uncertain"
    : delivery.status;
}

export async function listInvitations(
  db: Connection,
  actorId: string,
  filter?: string,
) {
  const wedding = await getWedding(db, actorId);
  if (wedding.role !== "admin") throw new ApiError("INVITE_FORBIDDEN");
  const Invite = await ready(db, "MemberInvite", memberInviteSchema);
  const rows = await Invite.find({ weddingId: wedding.id })
    .select(
      "inviteeName email intendedRole status tokenVersion delivery createdAt expiresAt claimedAt",
    )
    .sort({ updatedAt: -1, _id: -1 })
    .lean();
  const now = new Date();
  const counts = { invited: 0, pendingApproval: 0 };
  const invitations = [];
  for (const row of rows) {
    const status = invitationStatus(row, now);
    if (status === "invited") counts.invited++;
    if (status === "pending_approval") counts.pendingApproval++;
    if (filter && status !== filter) continue;
    invitations.push({
      id: row._id.toString(),
      inviteeName: row.inviteeName,
      email: row.email,
      intendedRole: row.intendedRole,
      status,
      tokenVersion: row.tokenVersion,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      claimedAt: row.claimedAt,
      deliveryQueuedAt: row.delivery?.queuedAt,
      deliveryStatus: row.delivery ? deliveryState(row.delivery, now) : null,
    });
  }
  return { invitations, counts };
}

export async function invitationDeliveryStatus(
  db: Connection,
  actorId: string,
  operationId: string,
) {
  const wedding = await getWedding(db, actorId);
  if (wedding.role !== "admin") throw new ApiError("INVITE_FORBIDDEN");
  const Invite = await ready(db, "MemberInvite", memberInviteSchema);
  const invite = await Invite.findOne({
    weddingId: wedding.id,
    $or: [
      { "delivery.requestedByUserId": actorId },
      {
        "delivery.requestedByUserId": { $exists: false },
        invitedByUserId: actorId,
      },
    ],
    "delivery.operationId": operationId,
  })
    .select("delivery intendedRole")
    .lean();
  const delivery = invite?.delivery;
  if (!delivery) throw new ApiError("OPERATION_NOT_FOUND");
  return {
    operationId,
    type: invite.intendedRole === "admin" ? "partner_invite" : "family_invite",
    status: deliveryState(delivery, new Date()),
  };
}

export async function queueInvitation(
  db: Connection,
  user: { id: string; name: string },
  action: SendAction,
  schedule: Schedule,
) {
  if (action.type === "resend")
    await checkResendEligibility(db, user.id, action);
  const send = await prepareInvitationMail().catch(() => {
    throw new ApiError("MAIL_UNAVAILABLE");
  });
  const operationId = crypto.randomUUID();
  const result = await changeInvitation(db, user.id, {
    ...action,
    operationId,
  });
  if (!("token" in result) || !result.token)
    throw new ApiError("INTERNAL_SERVER_ERROR");
  const { id, tokenVersion, token } = result;
  const Invite = await ready(db, "MemberInvite", memberInviteSchema);
  // Guard every completion, even if cancellation and reissue happen during SMTP.
  const attempt = {
    _id: id,
    tokenVersion,
    status: "invited",
    "delivery.operationId": operationId,
  } as const;
  async function fail() {
    await Invite.updateOne(
      { ...attempt, "delivery.status": { $in: ["queued", "running"] } },
      { $set: { status: "canceled", "delivery.status": "failed" } },
    );
  }
  async function deliver() {
    const running = { ...attempt, "delivery.status": "running" } as const;
    let invite;
    let wedding;
    try {
      invite = await Invite.findOneAndUpdate(
        {
          ...attempt,
          "delivery.status": "queued",
          "delivery.queuedAt": {
            $gt: new Date(Date.now() - deliveryTimeoutMs),
          },
          expiresAt: { $gt: new Date() },
        },
        { $set: { "delivery.status": "running" } },
        { returnDocument: "after" },
      );
      if (!invite) return;
      const Membership = await ready(db, "Membership", membershipSchema);
      const Wedding = await ready(db, "Wedding", weddingModelSchema);
      const [admin, currentWedding] = await Promise.all([
        Membership.exists({
          weddingId: invite.weddingId,
          userId: user.id,
          role: "admin",
          ...(invite.intendedRole === "admin" ? { adminSlot: 1 } : {}),
        }),
        Wedding.findOne({
          _id: invite.weddingId,
          "lifecycle.state": { $in: ["active", "completed"] },
        })
          .select("title")
          .lean(),
      ]);
      if (!admin || !currentWedding) return await fail();
      wedding = currentWedding;
      if (!(await Invite.exists(running))) return;
    } catch {
      // An ambiguous database write may belong to another callback.
      console.error("Invitation preparation failed.");
      return;
    }
    try {
      await send(invite.email, {
        inviteeName: invite.inviteeName,
        intendedRole: invite.intendedRole,
        inviterName: user.name,
        title: wedding.title,
        token,
      });
    } catch {
      // Never log provider errors, which may contain the recipient or link.
      await fail().catch(() => console.error("Invitation cleanup failed."));
      return;
    }

    // SMTP accepted the message. Only retry the guarded write, never the send.
    for (const wait of [0, 100, 300]) {
      if (wait) await delay(wait);
      try {
        await Invite.updateOne(running, {
          $set: { "delivery.status": "succeeded" },
        });
        return; // A superseded or already recorded attempt needs no further writes.
      } catch {
        // The previous write may have committed despite a lost acknowledgement.
      }
    }
    try {
      await Invite.updateOne(running, {
        $set: { "delivery.status": "uncertain" },
      });
    } catch {
      // If MongoDB stays unavailable, the running attempt times out to uncertain.
      console.error("Invitation delivery confirmation unavailable.");
    }
  }
  try {
    schedule(deliver);
  } catch {
    await fail();
    throw new ApiError("MAIL_UNAVAILABLE");
  }
  return {
    id,
    intendedRole: result.intendedRole,
    status: "invited",
    tokenVersion,
    operationId,
  };
}
