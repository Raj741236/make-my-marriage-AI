import { createHash, randomBytes } from "node:crypto";
import mongoose, {
  type Connection,
  type InferSchemaType,
  Types,
} from "mongoose";
import { ApiError } from "../../../lib/api/errors.ts";
import { ready } from "../../../lib/ready-model.ts";
import {
  coordinateWeddingChange,
  getUserModel,
} from "../../auth/models/user.model.ts";
import { membershipSchema } from "../../wedding/models/membership.model.ts";
import { weddingModelSchema } from "../../wedding/models/wedding.model.ts";
import { memberInviteSchema } from "../models/member-invite.model.ts";
import {
  inviteeSchema,
  deliveryTimeoutMs,
  invitationLifetimeMs,
  invitationToken,
} from "../schemas/invitation.ts";

export type SendAction =
  | { type: "invitePartner" | "inviteFamily"; input: unknown }
  | { type: "resend"; inviteId: string; tokenVersion: number };

// Routes supply the action and actor from trusted server context, never from form fields.
type Action =
  | (SendAction & { operationId?: string })
  | { type: "claim"; token: string }
  | {
      type: "cancel" | "approve" | "reject";
      inviteId: string;
      tokenVersion: number;
    };

export function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

// Reads must respect the deadline even before the next invitation write.
export function invitationStatus(
  invite: Pick<
    InferSchemaType<typeof memberInviteSchema>,
    "status" | "expiresAt"
  >,
  now = new Date(),
) {
  return invite.status === "invited" && invite.expiresAt <= now
    ? "expired"
    : invite.status;
}

type Invite = InferSchemaType<typeof memberInviteSchema>;

export function checkClaim(invite: Invite, now: Date) {
  if (invitationStatus(invite, now) !== "invited")
    throw new ApiError("INVITE_UNAVAILABLE");
  const { delivery } = invite;
  if (
    !delivery ||
    delivery.status === "succeeded" ||
    delivery.status === "uncertain"
  )
    return;
  // A received link remains redeemable if SMTP succeeded but its receipt was lost.
  const recent =
    delivery.queuedAt.getTime() + deliveryTimeoutMs > now.getTime();
  if (delivery.status === "running" && !recent) return;
  if (recent && (delivery.status === "running" || delivery.status === "queued"))
    throw new ApiError("INVITE_DELIVERY_PENDING", { retryAfter: 3 });
  throw new ApiError("INVITE_UNAVAILABLE");
}

function checkVersion(invite: Invite, version: number) {
  if (!Number.isSafeInteger(version) || version < 1)
    throw new ApiError("VALIDATION_ERROR");
  if (invite.tokenVersion !== version) throw new ApiError("INVITE_CONFLICT");
}

function checkResend(
  invite: Invite,
  version: number,
  adminSlot: number | null | undefined,
  now: Date,
) {
  checkVersion(invite, version);
  if (invitationStatus(invite, now) !== "invited")
    throw new ApiError("INVITE_UNAVAILABLE");
  if (invite.intendedRole === "admin" && adminSlot !== 1)
    throw new ApiError("INVITE_FORBIDDEN");
  if (!invite.delivery) return;
  if (invite.delivery.status !== "succeeded")
    throw new ApiError("INVITE_CONFLICT");
  const remaining = invite.delivery.queuedAt.getTime() + 60000 - now.getTime();
  if (remaining > 0)
    throw new ApiError("RATE_LIMIT_EXCEEDED", {
      retryAfter: Math.ceil(remaining / 1000),
    });
}

// Skip provider setup for ineligible requests. The transaction rechecks after SMTP verification.
export async function checkResendEligibility(
  db: Connection,
  actorId: string,
  action: Extract<SendAction, { type: "resend" }>,
) {
  const [Membership, Wedding, Invites] = await Promise.all([
    ready(db, "Membership", membershipSchema),
    ready(db, "Wedding", weddingModelSchema),
    ready(db, "MemberInvite", memberInviteSchema),
  ]);
  const admin = await Membership.findOne({
    userId: actorId,
    role: "admin",
  }).lean();
  if (!admin) throw new ApiError("INVITE_FORBIDDEN");
  const [editable, invite] = await Promise.all([
    Wedding.exists({
      _id: admin.weddingId,
      "lifecycle.state": { $in: ["active", "completed"] },
    }),
    Invites.findOne({
      _id: action.inviteId,
      weddingId: admin.weddingId,
    }).lean(),
  ]);
  if (!editable || !invite) throw new ApiError("INVITE_UNAVAILABLE");
  checkResend(invite, action.tokenVersion, admin.adminSlot, new Date());
}

export async function changeInvitation(
  db: Connection,
  actorId: string,
  action: Action,
) {
  if (!mongoose.isObjectIdOrHexString(actorId))
    throw new ApiError("INVITE_FORBIDDEN");
  const actor = new Types.ObjectId(actorId);
  const [Invite, Membership, Wedding] = await Promise.all([
    ready(db, "MemberInvite", memberInviteSchema),
    ready(db, "Membership", membershipSchema),
    ready(db, "Wedding", weddingModelSchema),
  ]);
  const User = getUserModel(db);
  try {
    return await db.transaction(async (session) => {
      const claim = action.type === "claim";
      if (claim && !invitationToken.safeParse(action.token).success)
        throw new ApiError("INVITE_UNAVAILABLE");
      const link = claim
        ? await Invite.findOne({
            tokenDigest: digest(action.token),
            status: "invited",
          }).session(session)
        : null;
      if (claim && !link) throw new ApiError("INVITE_UNAVAILABLE");
      const admin = claim
        ? null
        : await Membership.findOne({ userId: actor, role: "admin" }).session(
            session,
          );
      const weddingId = link?.weddingId ?? admin?.weddingId;
      if (!weddingId) throw new ApiError("INVITE_FORBIDDEN");
      // Coordinate with concurrent membership and lifecycle changes.
      const guard = await Wedding.updateOne(
        { _id: weddingId, "lifecycle.state": { $in: ["active", "completed"] } },
        { $inc: { mutationSeq: 1 } },
        { session },
      );
      if (!guard.matchedCount) throw new ApiError("INVITE_UNAVAILABLE");
      const now = new Date();

      async function admit(
        invite: InstanceType<typeof Invite>,
        userId: Types.ObjectId,
      ) {
        if (await Membership.exists({ userId }).session(session))
          throw new ApiError("WEDDING_ALREADY_EXISTS");
        await new Membership({
          weddingId,
          userId,
          role: invite.intendedRole,
          adminSlot: invite.intendedRole === "admin" ? 2 : undefined,
        }).save({ session });
        invite.status = "approved";
        invite.approvedAt = now;
        invite.approvedByUserId = claim ? invite.invitedByUserId : actor;
      }

      if (link) {
        checkClaim(link, now);
        if (
          !(await coordinateWeddingChange(
            db,
            session,
            actor,
            link.normalizedEmail,
          ))
        )
          throw new ApiError("INVITE_FORBIDDEN");
        link.claimedAt = now;
        link.claimedByUserId = actor;
        if (link.intendedRole === "admin") await admit(link, actor);
        else {
          if (await Membership.exists({ userId: actor }).session(session))
            throw new ApiError("WEDDING_ALREADY_EXISTS");
          link.status = "pending_approval";
        }
        await link.save({ session });
        return {
          id: link.id,
          intendedRole: link.intendedRole,
          status: link.status,
          tokenVersion: link.tokenVersion,
        };
      }

      if (
        "inviteId" in action &&
        !mongoose.isObjectIdOrHexString(action.inviteId)
      )
        throw new ApiError("INVITE_UNAVAILABLE");
      let invite;
      if (action.type === "invitePartner" || action.type === "inviteFamily") {
        const parsed = inviteeSchema.safeParse(action.input);
        if (!parsed.success) throw new ApiError("VALIDATION_ERROR");
        const { email } = parsed.data;
        const partner = action.type === "invitePartner";
        if (
          partner &&
          (admin?.adminSlot !== 1 ||
            (await Membership.exists({ weddingId, adminSlot: 2 }).session(
              session,
            )))
        )
          throw new ApiError("INVITE_CONFLICT");
        const recipient = await User.findOne({ normalizedEmail: email })
          .select("_id")
          .session(session);
        if (
          recipient &&
          (await Membership.exists({
            weddingId,
            userId: recipient._id,
          }).session(session))
        )
          throw new ApiError("INVITE_CONFLICT");
        // Expiration releases the partner slot, but never deletes invitation history.
        // A stopped development server loses its in-memory delivery callback.
        // Let the next request replace that attempt without retrying an uncertain send.
        if (partner)
          await Invite.updateMany(
            {
              weddingId,
              intendedRole: "admin",
              status: "invited",
              "delivery.status": { $in: ["queued", "running"] },
              "delivery.queuedAt": {
                $lte: new Date(now.getTime() - deliveryTimeoutMs),
              },
            },
            { $set: { status: "canceled", "delivery.status": "failed" } },
            { session },
          );
        await Invite.updateMany(
          { weddingId, status: "invited", expiresAt: { $lte: now } },
          { $set: { status: "expired" } },
          { session },
        );
        const previous = await Invite.findOne({
          weddingId,
          normalizedEmail: email,
        }).session(session);
        if (
          previous &&
          ["invited", "pending_approval"].includes(previous.status)
        )
          throw new ApiError("INVITE_CONFLICT");
        invite = previous ?? new Invite({ weddingId });
        invite.set({
          ...parsed.data,
          intendedRole: partner ? "admin" : "manager",
          status: "invited",
          invitedByUserId: actor,
          claimedAt: undefined,
          claimedByUserId: undefined,
          approvedAt: undefined,
          approvedByUserId: undefined,
        });
        if (previous) invite.tokenVersion++;
      } else if ("inviteId" in action) {
        invite = await Invite.findOne({
          _id: action.inviteId,
          weddingId,
        }).session(session);
        if (!invite) throw new ApiError("INVITE_UNAVAILABLE");
        // Reinviting reuses the ID. Compare the caller's snapshot on every transaction retry.
        if (action.type === "resend")
          checkResend(invite, action.tokenVersion, admin?.adminSlot, now);
        else checkVersion(invite, action.tokenVersion);
        if (action.type === "approve" || action.type === "reject") {
          if (
            invite.status !== "pending_approval" ||
            invite.intendedRole !== "manager" ||
            !invite.claimedByUserId
          )
            throw new ApiError("INVITE_UNAVAILABLE");
          if (action.type === "approve")
            await admit(invite, invite.claimedByUserId);
          else invite.status = "rejected";
          await invite.save({ session });
          return {
            id: invite.id,
            status: invite.status,
            tokenVersion: invite.tokenVersion,
          };
        }
        if (action.type === "cancel") {
          if (invitationStatus(invite, now) !== "invited")
            throw new ApiError("INVITE_UNAVAILABLE");
          invite.status = "canceled";
          if (
            invite.delivery &&
            ["queued", "running", "uncertain"].includes(invite.delivery.status)
          )
            invite.delivery.status = "canceled";
          await invite.save({ session });
          return {
            id: invite.id,
            status: invite.status,
            tokenVersion: invite.tokenVersion,
          };
        }
        if (action.type !== "resend") throw new ApiError("INVITE_UNAVAILABLE");
        invite.tokenVersion++;
      } else throw new ApiError("INVITE_UNAVAILABLE");

      // Only the delivery caller receives the raw link credential, never an API response.
      const token = randomBytes(32).toString("base64url");
      invite.delivery =
        "operationId" in action && action.operationId
          ? {
              operationId: action.operationId,
              requestedByUserId: actor,
              queuedAt: now,
              status: "queued",
            }
          : undefined;
      invite.tokenDigest = digest(token);
      invite.expiresAt = new Date(now.getTime() + invitationLifetimeMs);
      await invite.save({ session });
      const result = {
        id: invite.id,
        intendedRole: invite.intendedRole,
        status: invite.status,
        tokenVersion: invite.tokenVersion,
        token,
      };
      // Keep credentials out of JSON, object spreads and ordinary logging.
      return Object.defineProperty(result, "token", { enumerable: false });
    });
  } catch (error) {
    if (
      error instanceof mongoose.mongo.MongoServerError &&
      error.code === 11000
    )
      throw new ApiError("INVITE_CONFLICT");
    throw error;
  }
}
