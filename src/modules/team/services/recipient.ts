import { Types, type Connection, type ClientSession } from "mongoose";
import { ApiError } from "../../../lib/api/errors.ts";
import { ready } from "../../../lib/ready-model.ts";
import { getUserModel } from "../../auth/models/user.model.ts";
import type { currentSession } from "../../auth/services/session.ts";
import { weddingModelSchema } from "../../wedding/models/wedding.model.ts";
import { memberInviteSchema } from "../models/member-invite.model.ts";
import { checkClaim, digest, invitationStatus } from "./invitations.ts";

type Session = Awaited<ReturnType<typeof currentSession>>;
const available = { $in: ["active", "completed"] } as const;

export async function previewInvitation(
  db: Connection,
  token: string,
  session: Session,
) {
  const Invite = await ready(db, "MemberInvite", memberInviteSchema);
  const invite = await Invite.findOne({ tokenDigest: digest(token) }).lean();
  if (!invite) throw new ApiError("INVITE_UNAVAILABLE");
  const now = new Date();
  if (invitationStatus(invite, now) === "expired")
    throw new ApiError("INVITE_EXPIRED");
  if (!invite.claimedByUserId) checkClaim(invite, now);
  const Wedding = await ready(db, "Wedding", weddingModelSchema);
  const wedding = await Wedding.findOne({
    _id: invite.weddingId,
    "lifecycle.state": available,
  })
    .select("title")
    .lean();
  if (!wedding) throw new ApiError("INVITE_UNAVAILABLE");
  if (invite.claimedByUserId) {
    if (!session) return { state: "used" };
    if (!invite.claimedByUserId.equals(session.user.id))
      return { state: "mismatch", csrfToken: session.csrfToken };
    if (
      invite.status === "approved" &&
      !invite.weddingId.equals(session.membership?.weddingId)
    )
      throw new ApiError("INVITE_UNAVAILABLE");
    return { state: invite.status, weddingTitle: wedding.title };
  }
  const User = getUserModel(db);
  const inviter = await User.findById(invite.invitedByUserId)
    .select("name")
    .lean();
  const [local, domain] = invite.normalizedEmail.split("@");
  const details = {
    weddingTitle: wedding.title,
    inviterName: inviter?.name ?? "An administrator",
    maskedEmail: local.slice(0, 1) + "•••@" + domain,
    intendedRole: invite.intendedRole,
  };
  if (!session) return { ...details, state: "signedOut" };
  const matches = await User.exists({
    _id: session.user.id,
    normalizedEmail: invite.normalizedEmail,
  });
  return {
    ...details,
    csrfToken: session.csrfToken,
    state: !matches ? "mismatch" : session.membership ? "conflict" : "ready",
  };
}

// Pending requests take precedence over older decisions. Never infer access from an approval alone.
export async function recipientStatus(
  db: Connection,
  userId: string,
  weddingId?: string,
  session?: ClientSession,
) {
  const result = await db
    .collection("member_invites")
    .aggregate<{
      state: "approved" | "pending_approval" | "rejected";
      weddingTitle: string;
    }>(
      [
        {
          $match: {
            claimedByUserId: new Types.ObjectId(userId),
            ...(weddingId
              ? { weddingId: new Types.ObjectId(weddingId), status: "approved" }
              : { status: { $in: ["pending_approval", "rejected"] } }),
          },
        },
        { $sort: { status: 1, claimedAt: -1 } },
        {
          $lookup: {
            from: "weddings",
            localField: "weddingId",
            foreignField: "_id",
            as: "wedding",
          },
        },
        { $unwind: "$wedding" },
        { $match: { "wedding.lifecycle.state": available } },
        { $limit: 1 },
        {
          $project: {
            _id: 0,
            state: "$status",
            weddingTitle: "$wedding.title",
          },
        },
      ],
      { session },
    )
    .next();
  return result ?? { state: "none" as const };
}
