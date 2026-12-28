import { argon2id, hash } from "argon2";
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
  const { name, email, password } = registerSchema.parse(input);
  const UserModel = getUserModel(connection);
  // Wait for the unique index before accepting concurrent first registrations.
  await UserModel.init();
  const user = await UserModel.create({
    name,
    email,
    passwordHash: await hashPassword(password),
  });
  return { id: user._id.toString(), name: user.name, email: user.email };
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
  await user.save();
}
