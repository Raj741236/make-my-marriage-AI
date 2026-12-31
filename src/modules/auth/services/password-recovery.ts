import { randomBytes, createHash } from "node:crypto";
import type { Connection } from "mongoose";
import { getUserModel } from "../models/user.model.ts";
import { recoveryModel } from "../models/recovery-token.model.ts";
import { sessionModel } from "../models/session.model.ts";
import { changePassword } from "./credentials.ts";
import { ApiError } from "../../../lib/api/errors.ts";
import type { SendRecoveryMail } from "../../../lib/email/delivery.ts";

function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
function active(token: string) {
  return {
    tokenDigest: digest(token),
    consumedAt: null,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  };
}

export async function issueRecovery(
  db: Connection,
  email: string,
  sendRecoveryMail: SendRecoveryMail,
) {
  const user = await getUserModel(db)
    .findOne({ normalizedEmail: email })
    .select("email");
  if (!user) return;
  const model = await recoveryModel(db);
  const token = randomBytes(32).toString("base64url");
  const tokenDigest = digest(token);
  await model.replaceOne(
    { userId: user._id },
    {
      userId: user._id,
      tokenDigest,
      expiresAt: new Date(Date.now() + 15 * 60000),
    },
    { upsert: true, runValidators: true },
  );
  try {
    await sendRecoveryMail(user.email, token);
  } catch (error) {
    await model.updateOne({ tokenDigest }, { $set: { revokedAt: new Date() } });
    throw error;
  }
}

export async function checkLink(db: Connection, token: string) {
  const model = await recoveryModel(db);
  if (!(await model.exists(active(token))))
    throw new ApiError("RESET_LINK_UNAVAILABLE");
}

export async function resetPassword(
  db: Connection,
  token: string,
  password: string,
) {
  const model = await recoveryModel(db);
  const sessions = await sessionModel(db);
  return db.transaction(async (session) => {
    const record = await model.findOneAndUpdate(
      active(token),
      { $set: { consumedAt: new Date() } },
      { session },
    );
    if (!record) throw new ApiError("RESET_LINK_UNAVAILABLE");
    const user = await getUserModel(db)
      .findById(record.userId)
      .session(session);
    if (!user) throw new ApiError("RESET_LINK_UNAVAILABLE");
    // The transaction-bound document also binds the credential service's save().
    await changePassword(user, password);
    await sessions.deleteMany({ userId: user._id }, { session });
    return user.email;
  });
}
