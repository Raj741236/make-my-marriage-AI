import {
  Schema,
  type Connection,
  type InferSchemaType,
  type Model,
} from "mongoose";

// One slot per account. Replacing the digest revokes the previous link atomically.
const schema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, unique: true },
    tokenDigest: { type: String, required: true, unique: true, select: false },
    expiresAt: { type: Date, required: true },
    consumedAt: Date,
    revokedAt: Date,
  },
  { collection: "recovery_tokens", timestamps: true, strict: "throw" },
);
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
type Recovery = InferSchemaType<typeof schema>;
export async function recoveryModel(db: Connection) {
  const model: Model<Recovery> = db.models.RecoveryToken
    ? db.model<Recovery>("RecoveryToken")
    : db.model("RecoveryToken", schema);
  try {
    await model.init();
    return model;
  } catch (error) {
    if (db.models.RecoveryToken === model) db.deleteModel("RecoveryToken");
    throw error;
  }
}
