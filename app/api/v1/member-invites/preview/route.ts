import { recipientHandler } from "../../../../../src/modules/team/invitation-recipient-api.ts";
export const runtime = "nodejs";
export const POST = recipientHandler("preview");
export {
  POST as GET,
  POST as PUT,
  POST as PATCH,
  POST as DELETE,
  POST as HEAD,
  POST as OPTIONS,
};
