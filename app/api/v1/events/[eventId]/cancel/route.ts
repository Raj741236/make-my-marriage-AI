import { eventHandler } from "../../../../../../src/modules/events/event-api.ts";
export const runtime = "nodejs";
export async function POST(
  request: Request,
  context: { params: Promise<{ eventId: string }> },
) {
  return eventHandler(
    request,
    "events/:eventId/cancel",
    (await context.params).eventId,
  );
}
export {
  POST as GET,
  POST as PATCH,
  POST as DELETE,
  POST as HEAD,
  POST as OPTIONS,
  POST as PUT,
};
