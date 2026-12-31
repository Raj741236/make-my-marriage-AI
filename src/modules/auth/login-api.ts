import mongoose from "mongoose";
import { connectDatabase } from "../../lib/db.ts";
import { ApiError } from "../../lib/api/errors.ts";
import { apiResponse } from "../../lib/api/response.ts";
import { checkFirstParty, readJson } from "../../lib/api/request.ts";
import { clientKey, createRateLimit } from "../../lib/api/rate-limit.ts";
import { loginSchema } from "./schemas/login.ts";
import { verifyCredentials } from "./services/credentials.ts";
import {
  startSession,
  currentSession,
  endSession,
  checkCsrf,
  readToken,
  cookieHeader,
  validToken,
} from "./services/session.ts";

async function database(connect: typeof connectDatabase) {
  try {
    return await connect();
  } catch {
    throw new ApiError("DATABASE_UNAVAILABLE", {
      category: "DATABASE_CONNECTION",
    });
  }
}
function authRoute(
  action: "login" | "session" | "logout",
  handler: (req: Request, headers: Headers) => Promise<unknown>,
) {
  const method = action === "session" ? "GET" : "POST";
  return (request: Request) =>
    apiResponse(
      request,
      "/api/v1/auth/" + action,
      action === "logout" ? 204 : 200,
      async (headers) => {
        if (request.method !== method) throw new ApiError("METHOD_NOT_ALLOWED");
        if (method === "POST") checkFirstParty(request);
        try {
          return await handler(request, headers);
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
      method,
    );
}
export function createLoginHandler(connect = connectDatabase) {
  const byIp = createRateLimit(30, 15 * 60000);
  const failures = createRateLimit(5, 15 * 60000);
  return authRoute("login", async (request, headers) => {
    byIp(clientKey(request));
    const input = loginSchema.strict().safeParse(await readJson(request, 8192));
    if (!input.success) throw new ApiError("VALIDATION_ERROR");
    const { email, password } = input.data;
    const release = failures.reserve(email);
    let user, db;
    try {
      db = await database(connect);
      user = await verifyCredentials(db, email, password);
    } catch (error) {
      release();
      throw error;
    }
    if (!user) throw new ApiError("INVALID_CREDENTIALS");
    failures.reset(email);
    const { data, token } = await startSession(db, user);
    headers.set("Set-Cookie", cookieHeader(token));
    return data;
  });
}
function requireToken(request: Request) {
  const token = readToken(request);
  if (!validToken(token)) throw new ApiError("SESSION_EXPIRED");
  return token;
}
export const session = authRoute("session", async (request) => {
  const token = requireToken(request);
  const data = await currentSession(await database(connectDatabase), token);
  if (!data) throw new ApiError("SESSION_EXPIRED");
  return data;
});
export const logout = authRoute("logout", async (request, headers) => {
  const token = requireToken(request);
  checkCsrf(token, request.headers.get("x-csrf-token"));
  if (!(await endSession(await database(connectDatabase), token)))
    throw new ApiError("SESSION_EXPIRED");
  headers.set("Set-Cookie", cookieHeader(""));
});
