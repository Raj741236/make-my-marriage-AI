import type { z } from "zod";
import type { inviteeSchema, invitationStatuses } from "../schemas/invitation";
import { readWedding } from "@/modules/wedding/api/wedding";

export type Member = {
  id: string;
  name: string;
  email?: string;
  role: "admin" | "manager";
  isCreator: boolean;
  isCurrentUser: boolean;
  joinedAt: string;
  profilePhotoMediaId: string | null;
};
type Delivery =
  "queued" | "running" | "succeeded" | "failed" | "uncertain" | "canceled";
export type Invite = {
  id: string;
  inviteeName: string;
  email: string;
  intendedRole: Member["role"];
  status: (typeof invitationStatuses)[number];
  tokenVersion: number;
  createdAt: string;
  expiresAt: string;
  claimedAt?: string;
  deliveryQueuedAt?: string;
  deliveryStatus: Delivery | null;
};
export type Details = z.infer<typeof inviteeSchema>;
export type Action =
  | { type: "partner" | "family" }
  | { type: "remove"; member: Member }
  | { type: "cancel" | "approve" | "reject" | "resend"; invite: Invite };
export class TeamError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}
async function call<T>(path: string, options: RequestInit = {}): Promise<T> {
  const response = await fetch("/api/v1/" + path, {
    cache: "no-store",
    mode: "same-origin",
    redirect: "error",
    signal: AbortSignal.timeout(20000),
    ...options,
  });
  if (response.status === 204) return undefined as T;
  const body = await response.json();
  if (!response.ok) {
    const wait = Number(response.headers.get("Retry-After"));
    const message =
      response.status === 429
        ? wait
          ? "Please try again in " + wait + " seconds."
          : "Please try again later."
        : response.status === 409
          ? "This invitation or membership already exists or has changed. Review the latest team list."
          : response.status === 410 || response.status === 404
            ? "This item is no longer available. Review the latest team list."
            : response.status === 403
              ? "Your access has changed. Refresh the page before trying again."
              : response.status === 422
                ? "Check the details and try again."
                : body?.error?.code === "MAIL_UNAVAILABLE"
                  ? "Email delivery is unavailable. Try again later."
                  : "The team service is unavailable. Please try again.";
    throw new TeamError(message, response.status);
  }
  return body.data;
}
export async function loadTeam(
  weddingId: string,
  admin: boolean,
  signal: AbortSignal,
) {
  const [wedding, roster, history] = await Promise.all([
    readWedding(signal),
    call<{ members: Member[] }>("members", { signal }),
    admin
      ? call<{ invitations: Invite[] }>("member-invites", { signal })
      : { invitations: [] },
  ]);
  if (wedding === "login") throw new TeamError("Sign in again.", 401);
  if (
    wedding === "unavailable" ||
    wedding.id !== weddingId ||
    (wedding.role === "admin") !== admin
  )
    throw new TeamError("This wedding is unavailable.", 403);
  return { wedding, ...roster, ...history };
}
export type Team = Awaited<ReturnType<typeof loadTeam>>;
export async function updateTeam(
  action: Action,
  csrf: string,
  details?: Details,
) {
  const headers = {
    "X-MMM-Request": "1",
    "X-CSRF-Token": csrf,
    "Content-Type": "application/json",
  };
  if (action.type === "remove") {
    await call("members/" + action.member.id, { headers, method: "DELETE" });
    return;
  }
  const path =
    "invite" in action
      ? "member-invites/" + action.invite.id + "/" + action.type
      : action.type === "partner"
        ? "wedding/partner-invite"
        : "member-invites";
  const body =
    "invite" in action ? { tokenVersion: action.invite.tokenVersion } : details;
  const result = await call<{ operationId?: string }>(path, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  return result.operationId;
}
// A queued send can outlive this page. Never automatically repeat a write.
export async function checkDelivery(operationId: string, signal: AbortSignal) {
  for (let i = 0; i < 6; i++) {
    const { status } = await call<{ status: Delivery }>(
      "operations/" + operationId,
      { signal },
    );
    if (status !== "running" && status !== "queued") return status;
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
  return "running";
}
