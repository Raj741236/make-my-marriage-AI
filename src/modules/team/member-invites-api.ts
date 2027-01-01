import { ApiError } from "../../lib/api/errors.ts";
import { createRateLimit } from "../../lib/api/rate-limit.ts";
import { readJson } from "../../lib/api/request.ts";
import { createInvite, invitationSends } from "./partner-invite-api.ts";
import { invitationFilter, invitationVersion } from "./schemas/invitation.ts";
import {
  listInvitations,
  queueInvitation,
  type Schedule,
} from "./services/invitation-delivery.ts";
import { changeInvitation } from "./services/invitations.ts";
import { teamRequest } from "./team-request.ts";

const path = "/api/v1/member-invites";
const resends = createRateLimit(3, 3600000);

export function memberInvitesHandler(schedule: Schedule) {
  return (request: Request) =>
    teamRequest(
      request,
      path,
      "GET, POST",
      request.method === "GET" ? 200 : 202,
      async (db, user) => {
        if (request.method === "POST")
          return createInvite(request, db, user, "inviteFamily", schedule);
        const values = new URL(request.url).searchParams.getAll("status");
        const filter = invitationFilter.optional().safeParse(values[0]);
        if (values.length > 1 || !filter.success)
          throw new ApiError("VALIDATION_ERROR");
        return listInvitations(db, user.id, filter.data);
      },
    );
}

export function manageInvitation(
  request: Request,
  inviteId: string,
  action:
    | { type: "resend"; schedule: Schedule }
    | { type: "cancel" | "approve" | "reject" },
) {
  return teamRequest(
    request,
    path + "/:inviteId/" + action.type,
    "POST",
    action.type === "resend" ? 202 : 200,
    async (db, user, weddingId) => {
      const input = invitationVersion.safeParse(await readJson(request, 8192));
      if (!input.success || !/^[0-9a-f]{24}$/i.test(inviteId))
        throw new ApiError("VALIDATION_ERROR");
      const target = { inviteId, tokenVersion: input.data.tokenVersion };
      if (action.type !== "resend")
        return changeInvitation(db, user.id, { type: action.type, ...target });
      // Both admins share the same resend allowance. A failed request doesn't use a slot.
      const release = resends.reserve(weddingId + ":" + inviteId.toLowerCase());
      let releaseAdmin;
      try {
        releaseAdmin = invitationSends.reserve(user.id);
        return await queueInvitation(
          db,
          user,
          { type: "resend", ...target },
          action.schedule,
        );
      } catch (error) {
        release();
        releaseAdmin?.();
        throw error;
      }
    },
  );
}
