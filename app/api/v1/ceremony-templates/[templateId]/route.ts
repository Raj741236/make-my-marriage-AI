import { eventHandler } from "../../../../../src/modules/events/event-api.ts";
export const runtime = "nodejs";
export async function GET(
  request: Request,
  context: { params: Promise<{ templateId: string }> },
) {
  return eventHandler(
    request,
    "ceremony-templates/:templateId",
    (await context.params).templateId,
  );
}
export {
  GET as POST,
  GET as PATCH,
  GET as DELETE,
  GET as HEAD,
  GET as OPTIONS,
  GET as PUT,
};
