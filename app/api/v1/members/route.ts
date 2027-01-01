import { membersHandler } from "../../../../src/modules/team/members-api.ts";
export const runtime = "nodejs";
export const GET = membersHandler;
export {
  GET as POST,
  GET as PUT,
  GET as PATCH,
  GET as DELETE,
  GET as HEAD,
  GET as OPTIONS,
};
