import { removeMemberHandler } from "../../../../../src/modules/team/members-api.ts";
export const runtime = "nodejs";
export async function DELETE(
  request: Request,
  context: { params: Promise<{ membershipId: string }> },
) {
  return removeMemberHandler(request, (await context.params).membershipId);
}
export {
  DELETE as GET,
  DELETE as POST,
  DELETE as PUT,
  DELETE as PATCH,
  DELETE as HEAD,
  DELETE as OPTIONS,
};
