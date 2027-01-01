import {
  Schema,
  Types,
  type ClientSession,
  type Connection,
  type InferSchemaType,
  type Model,
} from "mongoose";
import { accountName, accountEmail } from "../schemas/account-fields.ts";

// Format guard for the application's node-argon2 profile, not password verification.
function isEncodedHash(value: string) {
  const parts =
    /^\$argon2id\$v=19\$m=65536,t=3,p=4\$([A-Za-z0-9+/]{22})\$([A-Za-z0-9+/]{43})$/.exec(
      value,
    );
  if (!parts) return false;
  return parts
    .slice(1)
    .every(
      (part) =>
        Buffer.from(part, "base64").toString("base64").replace(/=+$/, "") ===
        part,
    );
}

// select: false protects normal reads. Newly created documents and explicit
// credential lookups also need redaction when converted to plain objects.
function redactCredentials(_doc: unknown, result: Record<string, unknown>) {
  delete result.passwordHash;
  delete result.credentialVersion;
}

const userSchema = new Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      validate: {
        validator: (value: string) => accountName.safeParse(value).success,
        message: "Full name must be 2–100 characters.",
      },
    },
    email: {
      type: String,
      required: true,
      trim: true,
      immutable: true,
      validate: {
        validator: (value: string) => accountEmail.safeParse(value).success,
        message: "Enter a valid email address.",
      },
    },
    normalizedEmail: { type: String, required: true, immutable: true },
    passwordHash: {
      type: String,
      required: true,
      select: false,
      validate: {
        validator: isEncodedHash,
        message: "Expected an encoded Argon2id hash.",
      },
    },
    phoneNumber: { type: String, trim: true },
    profilePhotoMediaId: Schema.Types.ObjectId,
    passwordChangedAt: Date,
    weddingMutationSeq: { type: Number, select: false },
    credentialVersion: { type: Number, required: true, default: 0, min: 0 },
  },
  {
    collection: "users",
    timestamps: true,
    strict: "throw",
  },
);

userSchema.set("toJSON", { transform: redactCredentials });
userSchema.set("toObject", { transform: redactCredentials });

// Keep the lookup key server-derived. Email changes need a separate verified flow.
userSchema.pre("validate", function () {
  if (this.isNew && this.email) {
    this.normalizedEmail = this.email.toLowerCase();
  }
});
userSchema.index({ normalizedEmail: 1 }, { unique: true });

// Query validators only cover certain operators. Credentials require a document
// save through the auth service. Mongoose adds updatedAt and $setOnInsert.createdAt.
const profileFields = new Set([
  "name",
  "phoneNumber",
  "profilePhotoMediaId",
  "updatedAt",
]);
userSchema.pre(["updateOne", "updateMany", "findOneAndUpdate"], function () {
  const options = this.getOptions();
  if (options.upsert || options.overwrite) {
    throw new Error("User upserts and replacements are unsupported.");
  }
  const update = this.getUpdate();
  if (!update || Array.isArray(update))
    throw new Error("Expected a user profile update.");
  for (const [key, value] of Object.entries(update)) {
    if (
      key === "$setOnInsert" &&
      Object.keys(value).every((k) => k === "createdAt")
    )
      continue;
    const fields =
      key === "$set" || key === "$unset" ? Object.keys(value) : [key];
    if (fields.some((field) => !profileFields.has(field))) {
      throw new Error("Only profile fields can be updated by query.");
    }
  }
  this.setOptions({ runValidators: true, strict: "throw" });
});

function rejectUnsupportedWrite(): never {
  throw new Error(
    "User replacements and bulk writes are unsupported. Use create() or save().",
  );
}
userSchema.pre(["replaceOne", "findOneAndReplace"], rejectUnsupportedWrite);
userSchema.pre("bulkWrite", rejectUnsupportedWrite);
userSchema.pre("insertMany", rejectUnsupportedWrite);

export type User = InferSchemaType<typeof userSchema>;

// Write the same document on both paths so MongoDB retries a stale transaction
// even when the two operations would otherwise insert into different collections.
export async function coordinateWeddingChange(
  db: Connection,
  session: ClientSession,
  userId: string | Types.ObjectId,
  normalizedEmail?: string,
) {
  const result = await db
    .collection("users")
    .updateOne(
      {
        _id: new Types.ObjectId(userId),
        ...(normalizedEmail === undefined ? {} : { normalizedEmail }),
      },
      { $inc: { weddingMutationSeq: 1 } },
      { session },
    );
  return result.matchedCount === 1;
}

export function getUserModel(connection: Connection): Model<User> {
  // Development hot reload can retain the model compiled before credential
  // versioning. Recompile the model without touching the stored documents.
  const cached = connection.models.User;
  if (
    process.env.NODE_ENV === "development" &&
    cached &&
    !cached.schema.path("credentialVersion")
  ) {
    connection.deleteModel("User");
  }
  return connection.models.User
    ? connection.model<User>("User")
    : connection.model("User", userSchema);
}
