import { Schema } from "mongoose";

export const membershipSchema = new Schema(
  {
    weddingId: { type: Schema.Types.ObjectId, required: true },
    userId: { type: Schema.Types.ObjectId, required: true, unique: true },
    role: { type: String, enum: ["admin", "manager"], required: true },
    adminSlot: { type: Number, enum: [1, 2] },
    joinedAt: { type: Date, default: Date.now, required: true },
  },
  { collection: "memberships", timestamps: true, strict: "throw" },
);

membershipSchema.pre("validate", function () {
  if (this.role === "admin" && this.adminSlot == null)
    this.invalidate("adminSlot", "An administrator needs a slot.");
  if (this.role === "manager" && this.adminSlot !== undefined)
    this.invalidate(
      "adminSlot",
      "Managers cannot occupy an administrator slot.",
    );
});
membershipSchema.index({ weddingId: 1, role: 1 });
membershipSchema.index(
  { weddingId: 1, adminSlot: 1 },
  { unique: true, partialFilterExpression: { role: "admin" } },
);
