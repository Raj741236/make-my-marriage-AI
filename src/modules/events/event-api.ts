import mongoose from "mongoose";
import { dashboardSummary } from "../dashboard/services/dashboard-summary.ts";
import { connectDatabase } from "../../lib/db.ts";
import { ApiError } from "../../lib/api/errors.ts";
import { apiResponse } from "../../lib/api/response.ts";
import { checkFirstParty, readJson } from "../../lib/api/request.ts";
import {
  readToken,
  validToken,
  currentSession,
  checkCsrf,
} from "../auth/services/session.ts";
import { withEvents, type Scope } from "./services/event-access.ts";
import {
  templates,
  fromTemplate,
  createEvent,
  details,
  listEvents,
  calendar,
  changeEvent,
} from "./services/events.ts";
import {
  parse,
  objectId,
  selection,
  createBody,
  patchBody,
  listQuery,
  calendarQuery,
  versionBody,
  deletionVersion,
} from "./schemas/event-api.ts";
const routes = {
  "dashboard/summary": "GET",
  "ceremony-templates": "GET",
  "ceremony-templates/:templateId": "GET",
  events: "GET, POST",
  "events/from-template": "POST",
  "events/calendar": "GET",
  "events/:eventId": "GET, PATCH, DELETE",
  "events/:eventId/cancel": "POST",
} as const;
type Route = keyof typeof routes;
function dispatch(
  scope: Scope,
  route: Route,
  request: Request,
  id: string,
  body: unknown,
) {
  const params = new URL(request.url).searchParams;
  const query = Object.fromEntries(params);
  if (
    params.size !== Object.keys(query).length ||
    (params.size &&
      !(
        request.method === "GET" &&
        (route === "events" || route === "events/calendar")
      ))
  )
    throw new ApiError("VALIDATION_ERROR");
  switch (route) {
    case "dashboard/summary":
      return dashboardSummary(scope);
    case "ceremony-templates":
      return templates(scope);
    case "ceremony-templates/:templateId":
      return templates(scope, parse(objectId, id));
    case "events/from-template":
      return fromTemplate(scope, parse(selection, body));
    case "events/calendar":
      return calendar(scope, parse(calendarQuery, query));
    case "events":
      return request.method === "GET"
        ? listEvents(scope, parse(listQuery, query))
        : createEvent(scope, parse(createBody, body));
    case "events/:eventId/cancel":
      return changeEvent(scope, parse(objectId, id), {
        action: "cancel",
        ...parse(versionBody, body),
      });
    case "events/:eventId": {
      const eventId = parse(objectId, id);
      if (request.method === "GET") return details(scope, eventId);
      if (request.method === "DELETE")
        return changeEvent(scope, eventId, {
          action: "delete",
          version: parse(deletionVersion, request.headers.get("if-match")),
        });
      return changeEvent(scope, eventId, {
        action: "edit",
        input: parse(patchBody, body),
      });
    }
  }
}
export function eventHandler(request: Request, route: Route, id = "") {
  const { method } = request;
  const allowed = routes[route];
  const status =
    method === "DELETE"
      ? 204
      : method === "POST" && !route.endsWith("/cancel")
        ? 201
        : 200;
  return apiResponse(
    request,
    "/api/v1/" + route,
    status,
    async () => {
      if (!allowed.split(", ").includes(method))
        throw new ApiError("METHOD_NOT_ALLOWED");
      const token = readToken(request);
      if (!validToken(token)) throw new ApiError("SESSION_EXPIRED");
      if (method !== "GET") {
        checkFirstParty(request);
        checkCsrf(token, request.headers.get("x-csrf-token"));
      }
      let db;
      try {
        db = await connectDatabase();
      } catch {
        throw new ApiError("DATABASE_UNAVAILABLE", {
          category: "DATABASE_CONNECTION",
        });
      }
      try {
        const session = await currentSession(db, token);
        if (!session) throw new ApiError("SESSION_EXPIRED");
        if (!session.membership) throw new ApiError("EVENT_FORBIDDEN");
        const expectedWedding = request.headers.get("x-wedding-id");
        if (
          expectedWedding !== null &&
          expectedWedding !== session.membership.weddingId
        )
          throw new ApiError("EVENT_FORBIDDEN");
        const body =
          method === "POST" || method === "PATCH"
            ? await readJson(request, 16384)
            : undefined;
        return await withEvents(
          db,
          session.user.id,
          session.membership.weddingId,
          method !== "GET",
          (scope) => dispatch(scope, route, request, id, body),
        );
      } catch (error) {
        if (error instanceof mongoose.Error.ValidationError)
          throw new ApiError("VALIDATION_ERROR", {
            details: Object.values(error.errors).map((e) => ({
              field: e.path,
              message: e.message,
            })),
          });
        if (
          error instanceof mongoose.Error.VersionError ||
          error instanceof mongoose.Error.DocumentNotFoundError
        )
          throw new ApiError("EVENT_CONFLICT");
        if (
          error instanceof mongoose.mongo.MongoNetworkError ||
          error instanceof mongoose.mongo.MongoServerSelectionError ||
          error instanceof mongoose.Error.MongooseServerSelectionError
        )
          throw new ApiError("DATABASE_UNAVAILABLE", {
            category: "DATABASE_NETWORK",
          });
        throw error;
      }
    },
    allowed,
  );
}
