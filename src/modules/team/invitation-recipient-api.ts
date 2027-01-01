import { z } from "zod";
import { connectDatabase } from "../../lib/db.ts";
import { ApiError } from "../../lib/api/errors.ts";
import { apiResponse } from "../../lib/api/response.ts";
import { checkFirstParty, readJson } from "../../lib/api/request.ts";
import { clientKey, createRateLimit } from "../../lib/api/rate-limit.ts";
import {
  readToken,
  validToken,
  currentSession,
  checkCsrf,
} from "../auth/services/session.ts";
import { invitationToken } from "./schemas/invitation.ts";
import { changeInvitation } from "./services/invitations.ts";
import { previewInvitation, recipientStatus } from "./services/recipient.ts";

const limit = createRateLimit(60, 60000);
const body = z.strictObject({ token: invitationToken });
export function recipientHandler(action: "preview" | "claim" | "me") {
  const method = action === "me" ? "GET" : "POST";
  return (request: Request) =>
    apiResponse(
      request,
      "/api/v1/member-invites/" + action,
      200,
      async () => {
        if (request.method !== method) throw new ApiError("METHOD_NOT_ALLOWED");
        if (method === "POST") checkFirstParty(request);
        const cookie = readToken(request);
        if (action !== "preview" && !validToken(cookie))
          throw new ApiError("SESSION_EXPIRED");
        if (action === "claim" && validToken(cookie))
          checkCsrf(cookie, request.headers.get("x-csrf-token"));
        limit(action + ":" + clientKey(request));
        const input =
          action === "me"
            ? null
            : body.safeParse(await readJson(request, 8192));
        if (input && !input.success) throw new ApiError("VALIDATION_ERROR");
        let db;
        try {
          db = await connectDatabase();
        } catch {
          throw new ApiError("DATABASE_UNAVAILABLE", {
            category: "DATABASE_CONNECTION",
          });
        }
        try {
          const session = validToken(cookie)
            ? await currentSession(db, cookie)
            : null;
          if (action === "preview" && input)
            return await previewInvitation(db, input.data.token, session);
          if (!session) throw new ApiError("SESSION_EXPIRED");
          if (!input)
            return await recipientStatus(
              db,
              session.user.id,
              session.membership?.weddingId,
            );
          return await changeInvitation(db, session.user.id, {
            type: "claim",
            token: input.data.token,
          });
        } catch (error) {
          if (
            error instanceof Error &&
            [
              "MongoNetworkError",
              "MongoServerSelectionError",
              "MongooseServerSelectionError",
            ].includes(error.name)
          )
            throw new ApiError("DATABASE_UNAVAILABLE", {
              category: "DATABASE_NETWORK",
            });
          throw error;
        }
      },
      method,
    );
}
