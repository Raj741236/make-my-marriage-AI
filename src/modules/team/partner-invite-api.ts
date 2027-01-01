import mongoose, { type Connection } from "mongoose";
import { connectDatabase } from "../../lib/db.ts";
import { ApiError } from "../../lib/api/errors.ts";
import { apiResponse } from "../../lib/api/response.ts";
import { checkFirstParty, readJson } from "../../lib/api/request.ts";
import { createRateLimit } from "../../lib/api/rate-limit.ts";
import {
  checkCsrf,
  currentSession,
  readToken,
  validToken,
} from "../auth/services/session.ts";
import { inviteeSchema } from "./schemas/invitation.ts";
import {
  queueInvitation,
  invitationDeliveryStatus,
  type Schedule,
} from "./services/invitation-delivery.ts";

export const invitationSends = createRateLimit(10, 3600000);

export function partnerInviteHandler(schedule: Schedule) {
  return (request: Request) =>
    adminRequest(
      request,
      "/api/v1/wedding/partner-invite",
      "POST",
      202,
      (db, user) => createInvite(request, db, user, "invitePartner", schedule),
    );
}

export function operationHandler(request: Request, operationId: string) {
  return adminRequest(
    request,
    "/api/v1/operations/:operationId",
    "GET",
    200,
    (db, user) => invitationDeliveryStatus(db, user.id, operationId),
  );
}

type Actor = { id: string; name: string };
export async function createInvite(
  request: Request,
  db: Connection,
  user: Actor,
  type: "invitePartner" | "inviteFamily",
  schedule: Schedule,
) {
  const input = inviteeSchema.safeParse(await readJson(request, 8192));
  if (!input.success) throw new ApiError("VALIDATION_ERROR");
  invitationSends(user.id);
  return queueInvitation(db, user, { type, input: input.data }, schedule);
}

export function adminRequest(
  request: Request,
  path: string,
  allowed: "POST" | "GET" | "GET, POST",
  status: 200 | 202,
  run: (db: Connection, user: Actor, weddingId: string) => Promise<unknown>,
) {
  return apiResponse(
    request,
    path,
    status,
    async () => {
      if (!allowed.split(", ").includes(request.method))
        throw new ApiError("METHOD_NOT_ALLOWED");
      const token = readToken(request);
      if (!validToken(token)) throw new ApiError("SESSION_EXPIRED");
      if (request.method === "POST") {
        checkFirstParty(request);
        checkCsrf(token, request.headers.get("x-csrf-token"));
      }
      let db;
      try {
        db = await connectDatabase();
      } catch {
        throw new ApiError("DATABASE_UNAVAILABLE", {
          category: "DATABASE_CONNECTION",
        });
      }
      try {
        const session = await currentSession(db, token);
        if (!session) throw new ApiError("SESSION_EXPIRED");
        if (session.membership?.role !== "admin")
          throw new ApiError("INVITE_FORBIDDEN");
        return await run(db, session.user, session.membership.weddingId);
      } catch (error) {
        if (
          error instanceof mongoose.mongo.MongoNetworkError ||
          error instanceof mongoose.mongo.MongoServerSelectionError ||
          error instanceof mongoose.Error.MongooseServerSelectionError
        )
          throw new ApiError("DATABASE_UNAVAILABLE", {
            category: "DATABASE_NETWORK",
          });
        throw error;
      }
    },
    allowed,
  );
}
