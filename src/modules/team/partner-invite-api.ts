import type { Connection } from "mongoose";
import { ApiError } from "../../lib/api/errors.ts";
import { readJson } from "../../lib/api/request.ts";
import { createRateLimit } from "../../lib/api/rate-limit.ts";
import { teamRequest } from "./team-request.ts";
import { inviteeSchema } from "./schemas/invitation.ts";
import {
  queueInvitation,
  invitationDeliveryStatus,
  type Schedule,
} from "./services/invitation-delivery.ts";

export const invitationSends = createRateLimit(10, 3600000);

export function partnerInviteHandler(schedule: Schedule) {
  return (request: Request) =>
    teamRequest(
      request,
      "/api/v1/wedding/partner-invite",
      "POST",
      202,
      (db, user) => createInvite(request, db, user, "invitePartner", schedule),
    );
}

export function operationHandler(request: Request, operationId: string) {
  return teamRequest(
    request,
    "/api/v1/operations/:operationId",
    "GET",
    200,
    (db, user) => invitationDeliveryStatus(db, user.id, operationId),
  );
}

type Actor = { id: string; name: string };
export async function createInvite(
  request: Request,
  db: Connection,
  user: Actor,
  type: "invitePartner" | "inviteFamily",
  schedule: Schedule,
) {
  const input = inviteeSchema.safeParse(await readJson(request, 8192));
  if (!input.success) throw new ApiError("VALIDATION_ERROR");
  invitationSends(user.id);
  return queueInvitation(db, user, { type, input: input.data }, schedule);
}
