import {
  Schema,
  type Connection,
  type InferSchemaType,
  type Model,
} from "mongoose";

const schema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, unique: true },
    credentialVersion: { type: Number, required: true, min: 0 },
    tokenDigest: { type: String, required: true, unique: true, select: false },
    lastActivityAt: { type: Date, required: true },
    absoluteExpiresAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, required: true },
    updatedAt: { type: Date, required: true },
  },
  { collection: "sessions", strict: "throw" },
);
schema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

type Session = InferSchemaType<typeof schema>;
export async function sessionModel(db: Connection) {
  const cached = db.models.Session;
  if (
    process.env.NODE_ENV === "development" &&
    cached &&
    !cached.schema.path("credentialVersion")
  ) {
    db.deleteModel("Session");
  }
  const model: Model<Session> = db.models.Session
    ? db.model<Session>("Session")
    : db.model("Session", schema);
  try {
    await model.init();
    return model;
  } catch (error) {
    if (db.models.Session === model) db.deleteModel("Session");
    throw error;
  }
}
