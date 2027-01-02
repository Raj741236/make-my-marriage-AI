import mongoose from "mongoose";
import { connectDatabase } from "../../lib/db.ts";
import { ApiError } from "../../lib/api/errors.ts";
import { apiResponse } from "../../lib/api/response.ts";
import { checkFirstParty, readJson } from "../../lib/api/request.ts";
import {
  readToken,
  validToken,
  currentSession,
  checkCsrf,
} from "../auth/services/session.ts";
import { weddingSchema } from "./schemas/wedding.ts";
import { createWedding, getWedding } from "./services/wedding.ts";

export function weddingHandler(request: Request) {
  return apiResponse(
    request,
    "/api/v1/wedding",
    request.method === "POST" ? 201 : 200,
    async (headers) => {
      if (request.method !== "GET" && request.method !== "POST")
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
        if (request.method === "GET") {
          const wedding = await getWedding(db, session.user.id);
          headers.set("X-Server-Time", new Date().toISOString());
          return wedding;
        }
        const input = weddingSchema.safeParse(await readJson(request, 8192));
        if (!input.success)
          throw new ApiError("VALIDATION_ERROR", {
            details: input.error.issues.map((issue) => ({
              field: issue.path.join("."),
              message:
                issue.code === "unrecognized_keys"
                  ? "Unexpected fields."
                  : issue.message,
            })),
          });
        return await createWedding(db, session.user.id, input.data);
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
    "GET, POST",
  );
}
