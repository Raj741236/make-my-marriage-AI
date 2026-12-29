import { z } from "zod";
import { accountEmail } from "../schemas/account-fields.ts";
import type { RegistrationFields } from "../schemas/register";

const account = z.object({
  success: z.literal(true),
  data: z.object({
    id: z.string().min(1),
    name: z.string().min(1),
    email: accountEmail,
  }),
});
const issues = z
  .array(
    z.object({
      field: z.enum(["name", "email", "password"]),
      message: z.string().trim().min(1).max(200),
    }),
  )
  .nonempty();

type Result =
  | { kind: "created" }
  | { kind: "invalid"; details: z.infer<typeof issues> }
  | { kind: "error"; message: string; retryAfter?: number };

const uncertain =
  "We couldn’t confirm registration. Check your connection before trying again.";

export async function submitRegistration(
  {
    name,
    email,
    password,
  }: Pick<RegistrationFields, "name" | "email" | "password">,
  send: typeof fetch = fetch,
): Promise<Result> {
  let response: Response;
  try {
    response = await send("/api/v1/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-MMM-Request": "1" },
      body: JSON.stringify({ name, email, password }),
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
  } catch {
    return { kind: "error", message: uncertain };
  }

  switch (response.status) {
    case 201: {
      const body = await response.json().catch(() => null);
      const result = account.safeParse(body);
      const submitted = accountEmail.safeParse(email);
      return result.success &&
        submitted.success &&
        result.data.data.email === submitted.data
        ? { kind: "created" }
        : { kind: "error", message: uncertain };
    }
    case 409:
      return {
        kind: "invalid",
        details: [
          {
            field: "email",
            message: "An account with this email already exists.",
          },
        ],
      };
    case 422: {
      const body = await response.json().catch(() => null);
      const parsed = issues.safeParse(body?.error?.details);
      if (parsed.success) return { kind: "invalid", details: parsed.data };
      return {
        kind: "error",
        message: "Please check your registration details and try again.",
      };
    }
    case 429: {
      const seconds = Number(response.headers.get("Retry-After"));
      if (Number.isInteger(seconds) && seconds > 0 && seconds <= 86400) {
        const time = new Date(Date.now() + seconds * 1000).toLocaleTimeString();
        return {
          kind: "error",
          retryAfter: seconds,
          message: "Too many registration attempts. Try again at " + time + ".",
        };
      }
      return {
        kind: "error",
        message: "Too many registration attempts. Please try again later.",
      };
    }
    case 403:
      return {
        kind: "error",
        message:
          "Registration is unavailable from this address. Please use the configured application URL.",
      };
    case 413:
      return {
        kind: "error",
        message: "Your registration details are too long. Please shorten them.",
      };
    case 503:
      return {
        kind: "error",
        message:
          "Registration is temporarily unavailable. Please try again later.",
      };
    default:
      return {
        kind: "error",
        message: "Something went wrong. Please try again later.",
      };
  }
}
