import { weddingSchema, type Wedding } from "../schemas/wedding";
import { z } from "zod";

const endpoint = "/api/v1/wedding";
const savedWedding = weddingSchema.extend({
  id: z.string().min(1),
  role: z.enum(["admin", "manager"]),
  state: z.enum(["active", "completed", "archived"]),
});
export type SavedWedding = z.infer<typeof savedWedding>;

export async function readWedding(
  signal?: AbortSignal,
  syncClock?: (time: number) => void,
) {
  const timeout = AbortSignal.timeout(15000);
  const response = await fetch(endpoint, {
    cache: "no-store",
    mode: "same-origin",
    redirect: "error",
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
  });
  if (response.status === 401) return "login";
  if (response.status === 404) return "unavailable";
  if (!response.ok) throw new Error("Wedding unavailable");
  const wedding = savedWedding.parse((await response.json()).data);
  if (syncClock && !signal?.aborted) {
    const time = Date.parse(
      response.headers.get("X-Server-Time") ??
        response.headers.get("Date") ??
        "",
    );
    if (!Number.isFinite(time)) throw new Error("Server time unavailable");
    syncClock(time);
  }
  return wedding;
}

const fields = z.array(
  z.object({
    field: z.enum([
      "brideName",
      "groomName",
      "title",
      "weddingDate",
      "location.state",
      "location.city",
      "traditionCode",
    ]),
    message: z.string(),
  }),
);
export async function submitWedding(input: Wedding, csrfToken: string) {
  const response = await fetch(endpoint, {
    method: "POST",
    mode: "same-origin",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    headers: {
      "Content-Type": "application/json",
      "X-MMM-Request": "1",
      "X-CSRF-Token": csrfToken,
    },
    body: JSON.stringify(input),
  });
  switch (response.status) {
    case 201:
      return {
        destination: "/onboarding/success",
        weddingId: z
          .string()
          .min(1)
          .parse((await response.json()).data.id),
      } as const;
    case 409:
      return {
        destination:
          (await response.json()).error?.code === "INVITE_PENDING"
            ? "/pending-approval"
            : "/dashboard",
      } as const;
    case 401:
      return { destination: "/login" } as const;
    case 403:
      return {
        message:
          "We couldn’t verify your session. Refresh the page and sign in again if needed.",
      };
    case 422: {
      const details = fields.safeParse((await response.json()).error?.details);
      return {
        message: "Check your wedding details and try again.",
        fields: details.data,
      };
    }
    case 413:
      return {
        message:
          "Your wedding details are too long. Shorten them and try again.",
      };
    default:
      return {
        message:
          "Wedding creation is temporarily unavailable. Your entries are still here. Please try again.",
      };
  }
}
