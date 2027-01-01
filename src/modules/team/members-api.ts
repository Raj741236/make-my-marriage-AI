import { ApiError } from "../../lib/api/errors.ts";
import { teamRequest } from "./team-request.ts";
import { listMembers, removeManager } from "./services/members.ts";

export function membersHandler(request: Request) {
  return teamRequest(
    request,
    "/api/v1/members",
    "GET",
    200,
    (db, user) => listMembers(db, user.id),
    "members",
  );
}
export function removeMemberHandler(request: Request, membershipId: string) {
  return teamRequest(
    request,
    "/api/v1/members/:membershipId",
    "DELETE",
    204,
    async (db, user) => {
      if (!/^[0-9a-f]{24}$/i.test(membershipId))
        throw new ApiError("VALIDATION_ERROR");
      await removeManager(db, user.id, membershipId);
    },
    "members",
  );
}
