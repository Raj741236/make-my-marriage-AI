import { recoveryHandler } from "@/modules/auth/recovery-api";
export const runtime = "nodejs";
export const POST = recoveryHandler("forgot-password");
export {
  POST as GET,
  POST as PUT,
  POST as PATCH,
  POST as DELETE,
  POST as HEAD,
  POST as OPTIONS,
};
