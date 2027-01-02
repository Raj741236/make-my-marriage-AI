import { z } from "zod";
import { fromApi, toApi } from "../event-mappers";
import type { Fields, Ceremony } from "../model";
import type { Selection } from "../schemas/event-api";

export class EventError extends Error {
  code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}
const templates = z.array(
  z.object({
    id: z.string(),
    name: z.string(),
    version: z.int(),
    traditionCode: z.string(),
    ceremonies: z.array(z.object({ name: z.string(), code: z.string() })),
  }),
);
export type Template = z.infer<typeof templates>[number];
export type Mutation =
  | { kind: "save"; fields: Fields; previous?: Ceremony }
  | { kind: "import"; selection: Selection }
  | { kind: "cancel" | "complete" | "delete"; event: Ceremony };

export function eventClient(weddingId: string, csrf: string) {
  async function request(
    path: string,
    signal: AbortSignal,
    method = "GET",
    body?: unknown,
    version?: number,
  ) {
    const response = await fetch("/api/v1/" + path, {
      method,
      cache: "no-store",
      mode: "same-origin",
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(20000)]),
      headers: {
        "X-Wedding-Id": weddingId,
        ...(method === "GET"
          ? {}
          : { "X-MMM-Request": "1", "X-CSRF-Token": csrf }),
        ...(body ? { "Content-Type": "application/json" } : {}),
        ...(version !== undefined ? { "If-Match": '"' + version + '"' } : {}),
      },
      body: JSON.stringify(body),
    });
    if (response.status === 204) return;
    const payload = await response.json().catch(() => null);
    if (response.status === 401)
      throw new EventError("SESSION_EXPIRED", "Please log in again.");
    if (!response.ok || !payload?.success)
      throw new EventError(
        payload?.error?.code ?? "UNAVAILABLE",
        payload?.error?.message ??
          "Couldn’t confirm the request. Check your events before trying again.",
      );
    return payload;
  }
  return {
    async calendar(signal: AbortSignal, range: { from: string; to: string }) {
      const response = await request(
        "events/calendar?" + new URLSearchParams(range),
        signal,
      );
      return (response.data as unknown[]).map(fromApi);
    },
    async nextDate(signal: AbortSignal, from: string) {
      // A date-only range can include ceremonies that already ended today.
      const params = new URLSearchParams({
        from,
        status: "scheduled",
        sortBy: "startAt",
        sortOrder: "asc",
        limit: "10",
      });
      for (let page = 1; ; page++) {
        params.set("page", String(page));
        const result = await request("events?" + params, signal);
        for (const item of result.data) {
          const event = fromApi(item);
          if (
            event.startInstant !== undefined &&
            event.startInstant >= Date.now()
          )
            return event.date;
        }
        if (!result.pagination.hasNextPage) return;
      }
    },
    async list(signal: AbortSignal, query: string) {
      const params = new URLSearchParams(query);
      params.set("limit", "100");
      const result = new Map<string, Ceremony>();
      for (let page = 1; ; page++) {
        params.set("page", String(page));
        const response = await request("events?" + params, signal);
        for (const item of response.data) {
          const row = fromApi(item);
          result.set(row.id, row);
        }
        if (!response.pagination.hasNextPage) return [...result.values()];
      }
    },
    async templates(signal: AbortSignal) {
      return templates.parse(
        (await request("ceremony-templates", signal)).data,
      );
    },
    async details(id: string, signal: AbortSignal) {
      return fromApi((await request("events/" + id, signal)).data);
    },
    async write(action: Mutation, signal: AbortSignal) {
      if (action.kind === "import") {
        await request("events/from-template", signal, "POST", action.selection);
        return;
      }
      if (action.kind === "save") {
        const { previous, fields } = action;
        const body = toApi(fields, previous);
        if (previous && Object.keys(body).length === 1) {
          throw new EventError("NO_CHANGES", "Make a change before saving.");
        }
        const response = await request(
          previous ? "events/" + previous.id : "events",
          signal,
          previous ? "PATCH" : "POST",
          body,
        );
        return fromApi(response.data);
      }
      const { id, version } = action.event;
      const path = "events/" + id;
      if (action.kind === "delete") {
        await request(path, signal, "DELETE", undefined, version);
        return;
      }
      const result =
        action.kind === "cancel"
          ? await request(path + "/cancel", signal, "POST", { version })
          : await request(path, signal, "PATCH", {
              version,
              status: "completed",
            });
      return fromApi(result.data);
    },
  };
}
