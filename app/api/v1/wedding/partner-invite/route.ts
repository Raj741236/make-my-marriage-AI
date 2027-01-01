import { after } from "next/server";
import { partnerInviteHandler } from "../../../../../src/modules/team/partner-invite-api.ts";
export const runtime = "nodejs";
export const POST = partnerInviteHandler(after);
export {
  POST as GET,
  POST as PUT,
  POST as PATCH,
  POST as DELETE,
  POST as HEAD,
  POST as OPTIONS,
};
