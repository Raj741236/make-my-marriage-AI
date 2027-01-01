import mongoose, { type Connection } from "mongoose";
import { connectDatabase } from "../../lib/db.ts";
import { ApiError } from "../../lib/api/errors.ts";
import { apiResponse } from "../../lib/api/response.ts";
import { checkFirstParty } from "../../lib/api/request.ts";
import {
  checkCsrf,
  currentSession,
  readToken,
  validToken,
} from "../auth/services/session.ts";

type Actor = { id: string; name: string };
export function teamRequest(
  request: Request,
  path: string,
  allowed: "POST" | "GET" | "GET, POST" | "DELETE",
  status: 200 | 202 | 204,
  run: (db: Connection, user: Actor, weddingId: string) => Promise<unknown>,
  resource: "invitations" | "members" = "invitations",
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
      if (request.method !== "GET") {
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
        const memberRead = resource === "members" && request.method === "GET";
        if (
          !session.membership ||
          (!memberRead && session.membership.role !== "admin")
        )
          throw new ApiError(
            resource === "members" ? "MEMBER_FORBIDDEN" : "INVITE_FORBIDDEN",
          );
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
