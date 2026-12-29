import mongoose from "mongoose";
import { connectDatabase } from "../../lib/db.ts";
import { ApiError } from "../../lib/api/errors.ts";
import { apiResponse } from "../../lib/api/response.ts";
import { checkFirstParty, readJson } from "../../lib/api/request.ts";
import { clientKey, createRateLimit } from "../../lib/api/rate-limit.ts";
import { registerSchema } from "./schemas/register.ts";
import { registerUser } from "./services/credentials.ts";

const payloadSchema = registerSchema.strict();

export function createRegistrationHandler(connect = connectDatabase) {
  const consume = createRateLimit(5, 60 * 60 * 1000);
  return function register(request: Request) {
    return apiResponse(request, "/api/v1/auth/register", 201, async () => {
      if (request.method !== "POST") throw new ApiError("METHOD_NOT_ALLOWED");
      checkFirstParty(request);
      consume(clientKey(request));
      const result = payloadSchema.safeParse(await readJson(request, 8192));
      if (!result.success) {
        const details = result.error.issues.map((issue) => ({
          field: String(issue.path[0] ?? "body"),
          message:
            issue.code === "unrecognized_keys"
              ? "Only name, email and password are allowed."
              : issue.message,
        }));
        throw new ApiError("VALIDATION_ERROR", { details });
      }
      let connection;
      try {
        connection = await connect();
      } catch {
        throw new ApiError("DATABASE_UNAVAILABLE", {
          category: "DATABASE_CONNECTION",
        });
      }
      try {
        return await registerUser(connection, result.data);
      } catch (error) {
        if (error instanceof mongoose.Error.ValidationError) {
          // Only user-correctable fields may be disclosed. Never send driver messages.
          const fields = Object.keys(error.errors);
          if (
            fields.length &&
            fields.every((field) => field === "name" || field === "email")
          ) {
            throw new ApiError("VALIDATION_ERROR", {
              category: "MODEL_VALIDATION",
              details: fields.map((field) => ({
                field,
                message:
                  field === "name"
                    ? "Please check your full name."
                    : "Please check your email address.",
              })),
            });
          }
          throw new ApiError("INTERNAL_SERVER_ERROR", {
            category: "MODEL_VALIDATION",
          });
        }
        if (
          error instanceof mongoose.mongo.MongoServerError &&
          error.code === 11000 &&
          error.keyPattern?.normalizedEmail === 1
        ) {
          throw new ApiError("EMAIL_ALREADY_REGISTERED");
        }
        if (
          error instanceof mongoose.mongo.MongoNetworkError ||
          error instanceof mongoose.mongo.MongoServerSelectionError ||
          error instanceof mongoose.Error.MongooseServerSelectionError
        ) {
          throw new ApiError("DATABASE_UNAVAILABLE", {
            category: "DATABASE_NETWORK",
          });
        }
        throw error;
      }
    });
  };
}
