"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { readWedding, type SavedWedding } from "@/modules/wedding/api/wedding";
import { redirectUnlessLoggingOut } from "@/modules/auth/components/logout-button";
import { Button } from "@/components/ui/button";
import { Events } from "./events";
import {
  eventClient,
  EventError,
  type Mutation,
  type Template,
} from "./api/events";
import { today, type Ceremony } from "./model";
import {
  useScheduleRoute,
  calendarUrl,
  validDay,
  monthRange,
  reconcileMonth,
} from "./schedule";

export type Snapshot = {
  wedding: SavedWedding;
  events: Ceremony[];
  templates: Template[];
  event?: Ceremony;
  month?: string;
};
export type Filters = {
  query: string;
  filter: string;
  range: string;
  sort: string;
};
export const defaults: Filters = {
  query: "",
  filter: "",
  range: "",
  sort: "Date",
};
function queryString(f: Filters, day: string) {
  const params = new URLSearchParams();
  if (f.query.trim()) params.set("search", f.query.trim());
  if (f.filter)
    params.set(
      "status",
      ["Upcoming", "Ongoing", "Past"].includes(f.filter)
        ? "scheduled"
        : f.filter.toLowerCase(),
    );
  if (f.range === "Today") {
    params.set("from", day);
    params.set("to", day);
  }
  if (f.range === "Future") params.set("from", day);
  if (f.range === "Past") params.set("to", day);
  if (f.sort === "Newest first") params.set("sortOrder", "desc");
  if (f.sort === "Name") params.set("sortBy", "name");
  return params.toString();
}
type Props = { path: string[]; weddingId: string; csrfToken: string };
export function EventWorkspace(props: Props) {
  const { view } = useScheduleRoute();
  return (
    <Workspace
      key={JSON.stringify([props.weddingId, ...props.path, view])}
      {...props}
      view={view}
    />
  );
}
function Workspace({
  path,
  weddingId,
  csrfToken,
  view,
}: Props & { view: string }) {
  const [id] = path;
  const { day: selected, suffix, filter } = useScheduleRoute();
  const calendar = !id && view === "calendar";
  const month = calendar ? selected?.slice(0, 7) : undefined;
  const router = useRouter();
  const client = useMemo(
    () => eventClient(weddingId, csrfToken),
    [weddingId, csrfToken],
  );
  const [data, setData] = useState<Snapshot>();
  const [options, setOptions] = useState(defaults);
  const filters = { ...options, filter };
  function setFilters(next: Filters) {
    setOptions(next);
    if (next.filter !== filter) {
      const url = new URL(window.location.href);
      if (next.filter)
        url.searchParams.set("status", next.filter.toLowerCase());
      else url.searchParams.delete("status");
      window.history.replaceState(null, "", url);
    }
  }
  // Anchor event status to server time, then advance it with the monotonic clock.
  const serverEpoch = useRef<number | null>(null);
  const [now, setNow] = useState(0);
  const day = today(now);
  // The picker needs every imported ceremony code, even from hidden drafts.
  const query = id === "templates" ? "" : queryString(filters, day);
  const [readError, setReadError] = useState("");
  const [error, setError] = useState<EventError>();
  const [loading, setLoading] = useState(false);
  const [pending, setPending] = useState(false);
  const [attempt, retry] = useState(0);
  const refresh = useCallback(() => retry((n) => n + 1), []);
  const read = useRef<AbortController | null>(null);
  const write = useRef<AbortController | null>(null);
  const revoke = useCallback((reason: unknown) => {
    if (!(reason instanceof EventError)) return false;
    if (
      ![
        "SESSION_EXPIRED",
        "EVENT_FORBIDDEN",
        "WEDDING_NOT_FOUND",
        "FORBIDDEN",
      ].includes(reason.code)
    )
      return false;
    setData(undefined);
    write.current?.abort();
    redirectUnlessLoggingOut(
      reason.code === "SESSION_EXPIRED"
        ? "/login"
        : reason.code === "FORBIDDEN"
          ? location.href
          : "/onboarding",
    );
    return true;
  }, []);
  useEffect(() => {
    const timer = setInterval(() => {
      if (serverEpoch.current !== null)
        setNow(serverEpoch.current + performance.now());
    }, 30000);
    function focus() {
      if (!document.hidden && !write.current) {
        refresh();
      }
    }
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", focus);
      write.current?.abort();
    };
  }, [refresh]);
  useEffect(() => {
    const controller = new AbortController();
    read.current = controller;
    const { signal } = controller;
    async function load() {
      setLoading(true);
      try {
        const wedding = await readWedding(signal, (time) => {
          serverEpoch.current = time - performance.now();
          setNow(time);
        });
        if (signal.aborted) return;
        if (wedding === "login") throw new EventError("SESSION_EXPIRED", "");
        if (wedding === "unavailable" || wedding.id !== weddingId)
          throw new EventError("WEDDING_NOT_FOUND", "");
        if (serverEpoch.current === null)
          throw new Error("Server time unavailable");
        const serverTime = serverEpoch.current + performance.now();
        let events: Ceremony[] = [],
          templates: Template[] = [],
          event: Ceremony | undefined;
        if (calendar) {
          if (!month) {
            const next = await client.nextDate(
              signal,
              today(serverTime),
              serverTime,
            );
            if (!signal.aborted)
              window.history.replaceState(
                null,
                "",
                calendarUrl(
                  next ?? validDay(wedding.weddingDate) ?? today(serverTime),
                ),
              );
            return;
          }
          events = await client.calendar(signal, monthRange(month));
        } else if (!id || id === "templates") {
          [events, templates] = await Promise.all([
            client.list(
              signal,
              view === "itinerary" ? "sortBy=startAt&sortOrder=asc" : query,
            ),
            id === "templates" ? client.templates(signal) : Promise.resolve([]),
          ]);
        } else if (/^[a-f0-9]{24}$/i.test(id)) {
          try {
            event = await client.details(id, signal);
          } catch (err) {
            if (!(err instanceof EventError && err.code === "EVENT_NOT_FOUND"))
              throw err;
          }
        }
        if (!signal.aborted) {
          if (view === "itinerary" && !id)
            events = events.filter((e) => !e.draft && e.closed !== "Canceled");
          setData({ wedding, events, templates, event, month });
          setNow(serverEpoch.current + performance.now());
          setReadError("");
        }
      } catch (err) {
        if (!signal.aborted && !revoke(err))
          setReadError(
            "Couldn’t refresh events. Check your connection and try again.",
          );
      } finally {
        if (!signal.aborted) setLoading(false);
      }
    }
    const timer = setTimeout(load, query ? 250 : 0);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [client, id, weddingId, attempt, query, revoke, calendar, month, view]);
  async function submit(action: Mutation) {
    if (write.current || error?.code === "CHECK_CREATION") return false;
    const controller = new AbortController();
    write.current = controller;
    // Day selection is browser history within the same calendar workspace.
    function workspaceUrl() {
      const url = new URL(location.href);
      if (calendar) url.searchParams.delete("date");
      return url.href;
    }
    const here = workspaceUrl();
    read.current?.abort();
    setLoading(false);
    setPending(true);
    setError(undefined);
    let leaving = false;
    try {
      const saved = await client.write(action, controller.signal);
      if (controller.signal.aborted || here !== workspaceUrl()) return false;
      if (
        action.kind === "save" &&
        saved &&
        (id === "new" || path[1] === "edit")
      ) {
        router.replace("/events/" + saved.id + suffix);
        leaving = true;
      } else if (action.kind === "import" || (action.kind === "delete" && id)) {
        // Calendars, itineraries and status filters can hide the new drafts.
        router.replace(
          action.kind === "import" ? "/events" : "/events" + suffix,
        );
        leaving = true;
      } else {
        // A month switch can start another read before the write completes.
        read.current?.abort();
        setData((current) => {
          if (!current) return current;
          if (saved && id) return { ...current, event: saved };
          if (saved && current.month)
            return {
              ...current,
              events: reconcileMonth(current.events, saved, current.month),
            };
          if (
            action.kind === "delete" ||
            (action.kind === "cancel" && view !== "list")
          )
            return {
              ...current,
              events: current.events.filter((e) => e.id !== action.event.id),
            };
          return saved
            ? {
                ...current,
                events: current.events.map((e) =>
                  e.id === saved.id ? saved : e,
                ),
              }
            : current;
        });
        refresh();
      }
      return true;
    } catch (err) {
      if (controller.signal.aborted || here !== workspaceUrl() || revoke(err))
        return false;
      const failure =
        err instanceof EventError
          ? err
          : new EventError(
              "UNAVAILABLE",
              "We couldn’t confirm the change. Check the saved event before trying again.",
            );
      if (
        action.kind === "save" &&
        !action.previous &&
        [
          "UNAVAILABLE",
          "DATABASE_UNAVAILABLE",
          "INTERNAL_SERVER_ERROR",
        ].includes(failure.code)
      ) {
        // A lost response can follow a committed POST. Names aren't unique,
        // so offer a review instead of silently retrying or assuming success.
        let message =
          "We couldn’t confirm creation. Check your events before submitting again.";
        try {
          const rows = await client.list(
            controller.signal,
            new URLSearchParams({ search: action.fields.name }).toString(),
          );
          message = rows.some((e) => e.name === action.fields.name)
            ? "An event with this name is already saved. Review it before creating another."
            : "No matching event was found. Check again before retrying.";
        } catch (checkError) {
          if (controller.signal.aborted || revoke(checkError)) return false;
        }
        if (controller.signal.aborted || here !== workspaceUrl()) return false;
        setError(new EventError("CHECK_CREATION", message));
      } else setError(failure);
      refresh();
      return false;
    } finally {
      if (!controller.signal.aborted && !leaving) {
        write.current = null;
        setPending(false);
      }
    }
  }
  return (
    <main className="mx-auto max-w-content px-page py-8 md:py-12 wrap-anywhere">
      {readError && (
        <div className="mb-4 flex flex-wrap items-center gap-3" role="alert">
          {readError}
          <Button disabled={loading || pending} onClick={refresh}>
            Try again
          </Button>
        </div>
      )}
      {!data || (calendar && !selected) ? (
        !readError && <p role="status">Loading events…</p>
      ) : (
        <>
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
            <span>
              <strong className="text-primary">{data.wedding.title}</strong>
              {data.wedding.state === "archived" && " · Archived · Read only"}
            </span>
            <button
              className="min-h-11 text-primary font-semibold cursor-pointer"
              disabled={loading || pending}
              onClick={refresh}
            >
              {loading ? "Refreshing…" : "Refresh events"}
            </button>
          </div>
          <Events
            data={
              calendar && month !== data.month ? { ...data, events: [] } : data
            }
            unavailable={
              calendar && month !== data.month
                ? readError && !loading
                  ? "Month unavailable. Try again."
                  : "Loading month…"
                : undefined
            }
            now={now}
            path={path}
            view={view}
            filters={filters}
            setFilters={setFilters}
            submit={submit}
            pending={pending}
            error={error}
            clearError={() => setError(undefined)}
          />
        </>
      )}
    </main>
  );
}
