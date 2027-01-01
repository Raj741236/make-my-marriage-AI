import mongoose from "mongoose";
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
  queuePartnerInvite,
  partnerDeliveryStatus,
  type Schedule,
} from "./services/invitation-delivery.ts";

const byAdmin = createRateLimit(10, 3600000);

export function partnerInviteHandler(schedule: Schedule) {
  return (request: Request) => handle(request, { method: "POST", schedule });
}

export function operationHandler(request: Request, operationId: string) {
  return handle(request, { method: "GET", operationId });
}

function handle(
  request: Request,
  action:
    | { method: "POST"; schedule: Schedule }
    | { method: "GET"; operationId: string },
) {
  const creating = action.method === "POST";
  return apiResponse(
    request,
    creating
      ? "/api/v1/wedding/partner-invite"
      : "/api/v1/operations/:operationId",
    creating ? 202 : 200,
    async () => {
      if (request.method !== action.method)
        throw new ApiError("METHOD_NOT_ALLOWED");
      const token = readToken(request);
      if (!validToken(token)) throw new ApiError("SESSION_EXPIRED");
      if (creating) {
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
        if (!creating)
          return await partnerDeliveryStatus(
            db,
            session.user.id,
            action.operationId,
          );
        const input = inviteeSchema.safeParse(await readJson(request, 8192));
        if (!input.success) throw new ApiError("VALIDATION_ERROR");
        byAdmin(session.user.id);
        return await queuePartnerInvite(
          db,
          session.user,
          input.data,
          action.schedule,
        );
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
    action.method,
  );
}
