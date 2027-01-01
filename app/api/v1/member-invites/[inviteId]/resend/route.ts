import { after } from "next/server";
import { manageInvitation } from "../../../../../../src/modules/team/member-invites-api.ts";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  context: { params: Promise<{ inviteId: string }> },
) {
  return manageInvitation(request, (await context.params).inviteId, {
    type: "resend",
    schedule: after,
  });
}
export {
  POST as GET,
  POST as PUT,
  POST as PATCH,
  POST as DELETE,
  POST as HEAD,
  POST as OPTIONS,
};
