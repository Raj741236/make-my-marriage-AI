import { createRegistrationHandler } from "../../../../../src/modules/auth/register-api.ts";

export const runtime = "nodejs";
export const POST = createRegistrationHandler();
export {
  POST as GET,
  POST as PUT,
  POST as PATCH,
  POST as DELETE,
  POST as HEAD,
  POST as OPTIONS,
};
