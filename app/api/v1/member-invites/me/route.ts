import { recipientHandler } from "../../../../../src/modules/team/invitation-recipient-api.ts";
export const runtime = "nodejs";
export const GET = recipientHandler("me");
export {
  GET as POST,
  GET as PUT,
  GET as PATCH,
  GET as DELETE,
  GET as HEAD,
  GET as OPTIONS,
};
