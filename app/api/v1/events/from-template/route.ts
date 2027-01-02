import { eventHandler } from "../../../../../src/modules/events/event-api.ts";
export const runtime = "nodejs";
export async function POST(request: Request) {
  return eventHandler(request, "events/from-template");
}
export {
  POST as GET,
  POST as PATCH,
  POST as DELETE,
  POST as HEAD,
  POST as OPTIONS,
  POST as PUT,
};
