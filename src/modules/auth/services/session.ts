import {
  createHash,
  createHmac,
  randomBytes,
  timingSafeEqual,
} from "node:crypto";
import { Types, type ClientSession, type Connection } from "mongoose";
import { sessionModel } from "../models/session.model.ts";
import { getUserModel } from "../models/user.model.ts";
import { ApiError } from "../../../lib/api/errors.ts";

const day = 86400000;
const idle = 7 * day;
const lifetime = 30 * day;
const secure = process.env.NODE_ENV === "production";
export const sessionCookie = secure ? "__Host-mmm-session" : "mmm-session";

export function cookieHeader(token: string) {
  return (
    sessionCookie +
    "=" +
    token +
    "; Path=/; HttpOnly; SameSite=Lax; Max-Age=" +
    (token ? lifetime / 1000 : 0) +
    (secure ? "; Secure" : "")
  );
}
export function readToken(request: Request) {
  return request.headers
    .get("cookie")
    ?.split(";")
    .map((x) => x.trim())
    .find((x) => x.startsWith(sessionCookie + "="))
    ?.slice(sessionCookie.length + 1);
}
function digest(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
// The server-only high-entropy cookie keys a separate, session-bound CSRF value.
function csrf(token: string) {
  return createHmac("sha256", token).update("mmm:csrf:v1").digest("base64url");
}
export function checkCsrf(token: string, value: string | null) {
  const supplied = Buffer.from(value ?? "");
  const expected = Buffer.from(csrf(token));
  if (
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  )
    throw new ApiError("FORBIDDEN");
}
async function context(
  db: Connection,
  token: string,
  user: { id: string; name: string },
  absoluteExpiresAt: Date,
  session?: ClientSession,
) {
  // Membership can change while the cookie remains valid.
  const member = await db
    .collection("memberships")
    .findOne(
      { userId: new Types.ObjectId(user.id) },
      { projection: { weddingId: 1, role: 1 }, session },
    );
  return {
    user,
    membership: member
      ? { weddingId: member.weddingId.toString(), role: member.role }
      : null,
    session: { absoluteExpiresAt: absoluteExpiresAt.toISOString() },
    csrfToken: csrf(token),
  };
}
export async function startSession(
  db: Connection,
  user: { id: string; name: string; credentialVersion: number },
) {
  const model = await sessionModel(db);
  const startedAt = new Date();
  const token = randomBytes(32).toString("base64url");
  const absoluteExpiresAt = new Date(startedAt.getTime() + lifetime);
  const record = {
    userId: user.id,
    credentialVersion: user.credentialVersion,
    tokenDigest: digest(token),
    createdAt: startedAt,
    updatedAt: startedAt,
    lastActivityAt: startedAt,
    expiresAt: new Date(startedAt.getTime() + idle),
    absoluteExpiresAt,
  };
  // A delayed login must not overwrite a newer credential's session.
  const data = await db.transaction(async (session) => {
    const current = await getUserModel(db)
      .findById(user.id)
      .select("credentialVersion")
      .session(session);
    if (!current || current.credentialVersion !== user.credentialVersion)
      throw new ApiError("INVALID_CREDENTIALS");
    await model.replaceOne({ userId: user.id }, record, {
      session,
      upsert: true,
      runValidators: true,
    });
    return context(
      db,
      token,
      { id: user.id, name: user.name },
      absoluteExpiresAt,
      session,
    );
  });
  return { token, data };
}
export function validToken(token: string | undefined): token is string {
  return !!token && /^[A-Za-z0-9_-]{43}$/.test(token);
}
function active(token: string, now: Date) {
  return {
    tokenDigest: digest(token),
    expiresAt: { $gt: now },
    absoluteExpiresAt: { $gt: now },
  };
}
export async function currentSession(db: Connection, token: string) {
  const model = await sessionModel(db);
  const record = await model.findOne(active(token, new Date())).lean();
  if (!record) return null;
  const user = await getUserModel(db)
    .findById(record.userId)
    .select("name credentialVersion")
    .lean();
  // Legacy accounts start at version zero. Unversioned sessions fail closed.
  if (!user || (user.credentialVersion ?? 0) !== record.credentialVersion)
    return null;
  const now = new Date();
  const expiresAt = new Date(
    Math.min(now.getTime() + idle, record.absoluteExpiresAt.getTime()),
  );
  // Check again after the user lookup. An older request must never refresh a replacement.
  const result = await model.updateOne(active(token, now), {
    $max: { lastActivityAt: now, updatedAt: now, expiresAt },
  });
  if (!result.matchedCount) return null;
  return context(
    db,
    token,
    { id: user._id.toString(), name: user.name },
    record.absoluteExpiresAt,
  );
}
export async function endSession(db: Connection, token: string) {
  const model = await sessionModel(db);
  return (await model.deleteOne(active(token, new Date()))).deletedCount === 1;
}
