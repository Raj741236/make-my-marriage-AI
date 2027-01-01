import { after } from "next/server";
import { memberInvitesHandler } from "../../../../src/modules/team/member-invites-api.ts";
export const runtime = "nodejs";
export const POST = memberInvitesHandler(after);
export {
  POST as GET,
  POST as PUT,
  POST as PATCH,
  POST as DELETE,
  POST as HEAD,
  POST as OPTIONS,
};
