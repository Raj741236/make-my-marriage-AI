import type { Connection } from "mongoose";
import { ApiError } from "../../../lib/api/errors.ts";
import { ready } from "../../../lib/ready-model.ts";
import { getUserModel } from "../../auth/models/user.model.ts";
import { membershipSchema } from "../../wedding/models/membership.model.ts";
import { weddingModelSchema } from "../../wedding/models/wedding.model.ts";
import { getWedding } from "../../wedding/services/wedding.ts";

export async function listMembers(db: Connection, actorId: string) {
  const wedding = await getWedding(db, actorId);
  const Membership = await ready(db, "Membership", membershipSchema);
  const rows = await Membership.find({ weddingId: wedding.id })
    .sort({ role: 1, adminSlot: 1, joinedAt: 1, _id: 1 })
    .lean();
  // Access may have changed since getWedding. Authorize against the roster we return.
  const requester = rows.find((row) => row.userId.equals(actorId));
  if (!requester) throw new ApiError("MEMBER_FORBIDDEN");
  const admin = requester.role === "admin";
  const users = await getUserModel(db)
    .find({ _id: { $in: rows.map((row) => row.userId) } })
    .select(
      admin ? "name profilePhotoMediaId email" : "name profilePhotoMediaId",
    )
    .lean();
  const profiles = new Map(users.map((user) => [user._id.toString(), user]));
  return {
    members: rows.map((row) => {
      const profile = profiles.get(row.userId.toString());
      return {
        id: row._id.toString(),
        name: profile?.name ?? "Wedding member",
        role: row.role,
        isCreator: row.role === "admin" && row.adminSlot === 1,
        isCurrentUser: row.userId.equals(actorId),
        joinedAt: row.joinedAt,
        profilePhotoMediaId: profile?.profilePhotoMediaId?.toString() ?? null,
        ...(admin ? { email: profile?.email } : {}),
      };
    }),
  };
}

export async function removeManager(
  db: Connection,
  actorId: string,
  membershipId: string,
) {
  const [Membership, Wedding] = await Promise.all([
    ready(db, "Membership", membershipSchema),
    ready(db, "Wedding", weddingModelSchema),
  ]);
  return db.transaction(async (session) => {
    const admin = await Membership.findOne({
      userId: actorId,
      role: "admin",
    }).session(session);
    if (!admin) throw new ApiError("MEMBER_FORBIDDEN");
    const weddingId = admin.weddingId;
    const guard = await Wedding.updateOne(
      { _id: weddingId, "lifecycle.state": { $in: ["active", "completed"] } },
      { $inc: { mutationSeq: 1 } },
      { session },
    );
    if (!guard.matchedCount) throw new ApiError("WEDDING_NOT_FOUND");
    // Only the exact membership can be removed. A later rejoin has a different ID.
    const target = await Membership.findOne({
      _id: membershipId,
      weddingId,
    }).session(session);
    if (!target) throw new ApiError("MEMBER_NOT_FOUND");
    if (target.role !== "manager") throw new ApiError("MEMBER_FORBIDDEN");
    await target.deleteOne({ session });
  });
}
