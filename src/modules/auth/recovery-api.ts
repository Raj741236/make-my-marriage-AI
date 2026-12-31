import { after } from "next/server";
import { connectDatabase } from "../../lib/db.ts";
import { ApiError } from "../../lib/api/errors.ts";
import { apiResponse } from "../../lib/api/response.ts";
import { checkFirstParty, readJson } from "../../lib/api/request.ts";
import { clientKey, createRateLimit } from "../../lib/api/rate-limit.ts";
import { prepareRecoveryMail } from "../../lib/email/delivery.ts";
import { forgotSchema, linkSchema, resetSchema } from "./schemas/recovery.ts";
import {
  issueRecovery,
  checkLink,
  resetPassword,
} from "./services/password-recovery.ts";

const hour = 3600000;
const byEmail = createRateLimit(3, hour);
const cooldown = createRateLimit(1, 30000);

async function database() {
  try {
    return await connectDatabase();
  } catch {
    throw new ApiError("DATABASE_UNAVAILABLE", {
      category: "DATABASE_CONNECTION",
    });
  }
}

function schedule(send: () => Promise<void>) {
  after(async () => {
    try {
      await send();
    } catch {
      // Transport errors may include message bodies and recipient addresses.
      console.error("Recovery email processing failed.");
    }
  });
}

async function requestLink(body: unknown) {
  const input = forgotSchema.safeParse(body);
  if (!input.success) throw new ApiError("VALIDATION_ERROR");
  const { email } = input.data;
  const release = cooldown.reserve(email);
  try {
    const releaseEmail = byEmail.reserve(email);
    try {
      const db = await database();
      const send = await prepareRecoveryMail().catch(() => {
        throw new ApiError("MAIL_UNAVAILABLE");
      });
      // Keep both the account lookup and delivery outside the public response.
      schedule(() => issueRecovery(db, email, send));
      return {
        message: "If an account exists, we’ll send a password reset link.",
      };
    } catch (error) {
      releaseEmail();
      throw error;
    }
  } catch (error) {
    release();
    throw error;
  }
}

type Action = "forgot-password" | "reset-password/validate" | "reset-password";
export function recoveryHandler(action: Action) {
  const byIp = createRateLimit(action === "forgot-password" ? 20 : 60, hour);
  return (request: Request) =>
    apiResponse(
      request,
      "/api/v1/auth/" + action,
      action === "forgot-password" ? 202 : 204,
      async () => {
        if (request.method !== "POST") throw new ApiError("METHOD_NOT_ALLOWED");
        checkFirstParty(request);
        byIp(clientKey(request));
        const body = await readJson(request, 8192);
        if (action === "forgot-password") return requestLink(body);
        if (action === "reset-password/validate") {
          const link = linkSchema.safeParse(body);
          if (!link.success) throw new ApiError("RESET_LINK_UNAVAILABLE");
          return checkLink(await database(), link.data.token);
        }
        const reset = resetSchema.safeParse(body);
        if (!reset.success) throw new ApiError("VALIDATION_ERROR");
        const email = await resetPassword(
          await database(),
          reset.data.token,
          reset.data.newPassword,
        );
        schedule(async () => {
          const send = await prepareRecoveryMail();
          await send(email);
        });
      },
    );
}
