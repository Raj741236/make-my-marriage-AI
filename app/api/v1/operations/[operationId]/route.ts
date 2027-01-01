import { operationHandler } from "../../../../../src/modules/team/partner-invite-api.ts";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  context: { params: Promise<{ operationId: string }> },
) {
  return operationHandler(request, (await context.params).operationId);
}
export {
  GET as POST,
  GET as PUT,
  GET as PATCH,
  GET as DELETE,
  GET as HEAD,
  GET as OPTIONS,
};
