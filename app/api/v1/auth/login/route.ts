import { createLoginHandler } from "../../../../../src/modules/auth/login-api.ts";
export const runtime = "nodejs";
export const POST = createLoginHandler();
export {
  POST as GET,
  POST as PUT,
  POST as PATCH,
  POST as DELETE,
  POST as HEAD,
  POST as OPTIONS,
};
