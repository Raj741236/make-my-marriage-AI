import { eventHandler } from "../../../../../src/modules/events/event-api.ts";
export const runtime = "nodejs";
export async function GET(request: Request) {
  return eventHandler(request, "events/calendar");
}
export {
  GET as POST,
  GET as PATCH,
  GET as DELETE,
  GET as HEAD,
  GET as OPTIONS,
  GET as PUT,
};
