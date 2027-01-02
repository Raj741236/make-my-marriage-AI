import { eventHandler } from "../../../../../src/modules/events/event-api.ts";
export const runtime = "nodejs";
export function GET(request: Request) {
  return eventHandler(request, "dashboard/summary");
}
export {
  GET as POST,
  GET as PUT,
  GET as PATCH,
  GET as DELETE,
  GET as HEAD,
  GET as OPTIONS,
};
