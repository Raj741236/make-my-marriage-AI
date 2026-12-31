import mongoose, {
  type Connection,
  type Schema,
  type InferSchemaType,
} from "mongoose";
import { ApiError } from "../../../lib/api/errors.ts";
import { membershipSchema } from "../models/membership.model.ts";
import { weddingModelSchema } from "../models/wedding.model.ts";
import { websiteSettingsSchema } from "../models/website-settings.model.ts";
import type { Wedding } from "../schemas/wedding.ts";

// Wait for unique indexes before starting any transaction. Allow a fresh
// initialization attempt after a temporary Atlas outage.
async function ready<S extends Schema>(
  db: Connection,
  name: string,
  schema: S,
) {
  const model = db.models[name]
    ? db.model<InferSchemaType<S>>(name)
    : db.model<InferSchemaType<S>>(name, schema);
  try {
    await model.init();
    return model;
  } catch (error) {
    if (db.models[name] === model) db.deleteModel(name);
    throw error;
  }
}

export async function createWedding(
  db: Connection,
  userId: string,
  input: Wedding,
) {
  const [Membership, WeddingModel, Settings] = await Promise.all([
    ready(db, "Membership", membershipSchema),
    ready(db, "Wedding", weddingModelSchema),
    ready(db, "WebsiteSettings", websiteSettingsSchema),
  ]);
  try {
    return await db.transaction(async (session) => {
      if (await Membership.exists({ userId }).session(session))
        throw new ApiError("WEDDING_ALREADY_EXISTS");
      const wedding = await new WeddingModel({
        ...input,
        createdByUserId: userId,
      }).save({ session });
      const weddingId = wedding._id;
      await new Membership({
        userId,
        weddingId,
        role: "admin",
        adminSlot: 1,
      }).save({ session });
      await new Settings({ weddingId }).save({ session });
      return {
        id: weddingId.toString(),
        title: wedding.title,
        weddingDate: wedding.weddingDate,
        role: "admin",
        state: "active",
      };
    });
  } catch (error) {
    // Concurrent requests can both pass the lookup before either commits.
    if (
      error instanceof mongoose.mongo.MongoServerError &&
      error.code === 11000 &&
      error.keyPattern?.userId === 1
    )
      throw new ApiError("WEDDING_ALREADY_EXISTS");
    throw error;
  }
}

export async function getWedding(db: Connection, userId: string) {
  const Membership = await ready(db, "Membership", membershipSchema);
  const member = await Membership.findOne({ userId }).lean();
  if (!member) throw new ApiError("WEDDING_NOT_FOUND");
  const WeddingModel = await ready(db, "Wedding", weddingModelSchema);
  const wedding = await WeddingModel.findById(member.weddingId).lean();
  // Admin recovery is a separate operation. Enforce archive expiry even
  // before the purge worker updates the stored state.
  if (!wedding?.lifecycle) throw new ApiError("WEDDING_NOT_FOUND");
  const { state, archiveExpiresAt } = wedding.lifecycle;
  const readableArchive =
    state === "archived" &&
    archiveExpiresAt instanceof Date &&
    archiveExpiresAt.getTime() > Date.now();
  if (state !== "active" && state !== "completed" && !readableArchive)
    throw new ApiError("WEDDING_NOT_FOUND");
  return {
    id: wedding._id.toString(),
    title: wedding.title,
    brideName: wedding.brideName,
    groomName: wedding.groomName,
    weddingDate: wedding.weddingDate,
    timezone: wedding.timezone,
    location: wedding.location,
    traditionCode: wedding.traditionCode,
    role: member.role,
    state,
  };
}
