import { argon2id, hash, verify } from "argon2";
import { randomBytes } from "node:crypto";
import type { Connection, HydratedDocument } from "mongoose";
import { getUserModel, type User } from "../models/user.model.ts";
import { registerSchema } from "../schemas/register.ts";

function hashPassword(password: string) {
  return hash(password, {
    type: argon2id,
    memoryCost: 65536,
    timeCost: 3,
    parallelism: 4,
    hashLength: 32,
  });
}

export async function registerUser(connection: Connection, input: unknown) {
  // Validate independently of the HTTP handler for other service callers.
  const { name, email, password } = registerSchema.parse(input);
  const UserModel = getUserModel(connection);
  // Wait for the unique index before accepting concurrent first registrations.
  try {
    await UserModel.init();
  } catch (error) {
    // Mongoose caches rejected init promises. Evict only the failed model,
    // leaving any replacement installed by a concurrent request intact.
    if (connection.models.User === UserModel) connection.deleteModel("User");
    throw error;
  }
  const user = await UserModel.create({
    name,
    email,
    passwordHash: await hashPassword(password),
  });
  return { id: user._id.toString(), name: user.name, email: user.email };
}

// Use the same Argon2 work for unknown emails without creating a user.
let dummyHash: Promise<string> | undefined;
export async function verifyCredentials(
  connection: Connection,
  email: string,
  password: string,
) {
  // Initialize on the first login regardless of whether that address exists.
  dummyHash ??= hashPassword(randomBytes(32).toString("hex")).catch((error) => {
    dummyHash = undefined;
    throw error;
  });
  const [user, fallback] = await Promise.all([
    getUserModel(connection)
      .findOne({ normalizedEmail: email })
      .select("+passwordHash"),
    dummyHash,
  ]);
  const valid = await verify(user?.passwordHash ?? fallback, password);
  if (!user || !valid) return null;
  // Capture the version from the same document as the verified hash.
  return {
    id: user._id.toString(),
    name: user.name,
    credentialVersion: user.credentialVersion,
  };
}

// The caller must authorize the password change before invoking this operation.
export async function changePassword(
  user: HydratedDocument<User>,
  password: string,
) {
  user.passwordHash = await hashPassword(
    registerSchema.shape.password.parse(password),
  );
  user.passwordChangedAt = new Date();
  user.$inc("credentialVersion", 1);
  await user.save();
}
