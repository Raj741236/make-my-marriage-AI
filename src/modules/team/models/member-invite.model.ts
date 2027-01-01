import { Schema } from "mongoose";
import {
  accountEmail,
  accountName,
} from "../../auth/schemas/account-fields.ts";

const id = Schema.Types.ObjectId;
export const memberInviteSchema = new Schema(
  {
    weddingId: { type: id, required: true, immutable: true },
    inviteeName: {
      type: String,
      required: true,
      trim: true,
      validate: (value: string) => accountName.safeParse(value).success,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      validate: (value: string) => accountEmail.safeParse(value).success,
    },
    normalizedEmail: { type: String, required: true },
    intendedRole: { type: String, enum: ["admin", "manager"], required: true },
    invitedByUserId: { type: id, required: true },
    claimedByUserId: id,
    claimedAt: Date,
    approvedByUserId: id,
    approvedAt: Date,
    tokenDigest: {
      type: String,
      match: /^[a-f0-9]{64}$/,
      required: true,
      unique: true,
      select: false,
    },
    tokenVersion: {
      type: Number,
      min: 1,
      default: 1,
      required: true,
      validate: Number.isSafeInteger,
    },
    status: {
      type: String,
      enum: [
        "invited",
        "pending_approval",
        "approved",
        "rejected",
        "canceled",
        "expired",
      ],
      default: "invited",
      required: true,
    },
    expiresAt: { type: Date, required: true },
    // Only the current attempt is needed. Never persist the raw invitation link.
    delivery: {
      type: new Schema(
        {
          operationId: { type: String, required: true },
          queuedAt: { type: Date, required: true },
          status: {
            type: String,
            enum: [
              "queued",
              "running",
              "succeeded",
              "failed",
              "canceled",
              "uncertain",
            ],
            required: true,
          },
        },
        { _id: false },
      ),
    },
  },
  {
    collection: "member_invites",
    strict: "throw",
    timestamps: true,
    optimisticConcurrency: true,
  },
);

memberInviteSchema.set("toJSON", {
  transform: (_doc, ret) => {
    Reflect.deleteProperty(ret, "tokenDigest");
  },
});
memberInviteSchema.set("toObject", {
  transform: (_doc, ret) => {
    Reflect.deleteProperty(ret, "tokenDigest");
  },
});

memberInviteSchema.index(
  { weddingId: 1, normalizedEmail: 1 },
  { unique: true },
);
memberInviteSchema.index({ weddingId: 1, status: 1 });
// Only one unclaimed partner link may reserve the second admin seat.
memberInviteSchema.index(
  { weddingId: 1 },
  {
    unique: true,
    partialFilterExpression: { intendedRole: "admin", status: "invited" },
  },
);

memberInviteSchema.pre("validate", function () {
  this.normalizedEmail = this.email;
  const claimed = ["pending_approval", "approved", "rejected"].includes(
    this.status,
  );
  const approved = this.status === "approved";
  if (claimed !== !!this.claimedAt || claimed !== !!this.claimedByUserId)
    this.invalidate("claimedAt", "Claim details must match invitation state.");
  if (approved !== !!this.approvedAt || approved !== !!this.approvedByUserId)
    this.invalidate(
      "approvedAt",
      "Approval details must match invitation state.",
    );
  if (this.intendedRole === "admin" && claimed && !approved)
    this.invalidate("status", "Partner claims are admitted directly.");
});
