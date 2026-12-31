import { session } from "../../../../../src/modules/auth/login-api.ts";
export const runtime = "nodejs";
export const GET = session;
export {
  GET as POST,
  GET as PUT,
  GET as PATCH,
  GET as DELETE,
  GET as HEAD,
  GET as OPTIONS,
};
