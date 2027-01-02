import Link from "next/link";
import {
  CalendarDays,
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  MapPin,
  Plus,
  Radio,
  RefreshCw,
} from "lucide-react";
import { ActionLink } from "@/components/ui/action-link";
import { clock, dayLabel } from "@/modules/events/model";
import { local } from "@/modules/events/event-mappers";
import type { Summary, useDashboard } from "../use-dashboard";
import { Rings } from "./wedding-countdown";

const metrics = [
  ["total", "Total events", CalendarDays],
  ["upcoming", "Upcoming", CalendarClock],
  ["ongoing", "Ongoing", Radio],
  ["completed", "Completed", CheckCircle2],
] as const;
function EventRow({
  event,
  live = false,
}: {
  event: Summary["upcomingEvents"][number];
  live?: boolean;
}) {
  const [date, start] = local(event.startAt).split("T");
  const [endDate, end] = local(event.endAt).split("T");
  return (
    <Link
      href={"/events/" + event.id}
      className={
        "flex items-center gap-3 rounded-xl border p-4 md:gap-5 md:p-5 hover:border-primary " +
        (live ? "bg-accent/30 border-primary/30" : "bg-card border-border")
      }
    >
      <span className="rounded-lg bg-background w-14 py-2 shrink-0 text-center text-primary font-heading font-bold">
        <span className="block text-2xl">{date.slice(-2)}</span>
        {new Date(event.startAt).toLocaleString("en-GB", {
          month: "short",
          timeZone: "Asia/Kolkata",
        })}
      </span>
      <span className="flex-1 min-w-0">
        {live && (
          <span className="inline-block rounded-full bg-primary-container text-primary-foreground type-label-md px-3 py-1 mb-1">
            Ongoing
          </span>
        )}
        <span className="block type-title-md">{event.name}</span>
        <span className="block type-body-sm mt-1">
          {dayLabel(date)} · {clock(start)} –{" "}
          {date !== endDate && dayLabel(endDate) + " · "}
          {clock(end)} IST
        </span>
        {event.venue && (
          <span className="mt-1 flex items-center gap-1 type-body-sm text-muted-foreground">
            <MapPin size={15} className="shrink-0" />
            {event.venue}
          </span>
        )}
      </span>
      <ChevronRight className="text-primary shrink-0" size={18} />
    </Link>
  );
}

export function EventOverview({
  data,
  failed,
  busy,
  refresh,
}: ReturnType<typeof useDashboard>) {
  const writable = data && data.wedding.state !== "archived";
  const counts = data?.events;
  const add = (
    <ActionLink href="/events/new" className="gap-2">
      <Plus size={18} />
      Add event
    </ActionLink>
  );
  return (
    <section aria-label="Wedding events" className="mt-8 md:mt-10 space-y-5">
      <div className="flex flex-wrap gap-3 items-center justify-between">
        <h2 className="type-headline-sm">Ceremonies &amp; events</h2>
        <button
          type="button"
          onClick={refresh}
          disabled={busy}
          className="flex items-center gap-2 type-label-lg min-h-11 text-primary cursor-pointer disabled:opacity-60"
        >
          <RefreshCw
            size={16}
            className={busy ? "motion-safe:animate-spin" : ""}
          />
          {failed ? "Retry" : "Refresh events"}
        </button>
      </div>
      {failed ? (
        <p role="alert">
          {data
            ? "Couldn’t refresh events. Showing the last saved summary."
            : "Couldn’t load events. Please try again."}
        </p>
      ) : (
        !data && <p role="status">Loading events…</p>
      )}
      {counts && data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 md:gap-5">
            {metrics.map(([key, label, Icon]) => (
              <Link
                key={key}
                href={key === "total" ? "/events" : "/events?status=" + key}
                className="rounded-xl bg-card border border-border shadow-ambient p-4 md:p-5 hover:border-primary"
              >
                <span className="flex flex-wrap items-center gap-2 type-label-lg">
                  <Icon size={20} className="text-primary" />
                  {label}
                </span>
                <span className="block mt-2 type-headline-lg text-primary">
                  {counts[key]}
                </span>
              </Link>
            ))}
          </div>
          <div className="flex flex-wrap gap-x-5 empty:hidden">
            {(["draft", "past", "canceled"] as const).map(
              (key) =>
                counts[key] > 0 && (
                  <Link
                    key={key}
                    className="type-label-lg text-primary py-3 capitalize"
                    href={"/events?status=" + key}
                  >
                    {key} ({counts[key]})
                  </Link>
                ),
            )}
          </div>
          {counts.total === 0 ? (
            <div className="text-center rounded-xl border border-border bg-card p-6 md:p-10">
              <Rings className="mx-auto" />
              <h3 className="mt-3 type-title-md">
                {writable
                  ? "Let’s plan your celebrations"
                  : "No events in this archive"}
              </h3>
              {writable && (
                <>
                  <p className="mt-2 type-body-sm text-muted-foreground">
                    Start with a ceremony template or create your first event.
                  </p>
                  <div className="flex flex-col sm:flex-row justify-center gap-3 mt-5">
                    <ActionLink href="/events/templates" variant="outline">
                      Use a template
                    </ActionLink>
                    {add}
                  </div>
                </>
              )}
            </div>
          ) : (
            <>
              {counts.ongoing > 0 && (
                <div className="space-y-3">
                  <h3 className="type-title-md">Happening now</h3>
                  {data.ongoingEvents.map((event) => (
                    <EventRow key={event.id} event={event} live />
                  ))}
                  {counts.ongoing > 3 && (
                    <Link
                      className="inline-block text-primary type-label-lg"
                      href="/events?status=ongoing"
                    >
                      View all ongoing events
                    </Link>
                  )}
                </div>
              )}
              <div className="space-y-3">
                <h3 className="type-title-md">Upcoming celebrations</h3>
                {data.upcomingEvents.map((event) => (
                  <EventRow key={event.id} event={event} />
                ))}
                {!counts.upcoming && (
                  <p className="type-body-sm text-muted-foreground">
                    {counts.completed === counts.total
                      ? "All celebrations are complete."
                      : counts.draft && writable
                        ? "Schedule your drafts to see upcoming celebrations here."
                        : "No upcoming events scheduled."}
                  </p>
                )}
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-end gap-3">
                <ActionLink href="/events" variant="outline">
                  View all events
                </ActionLink>
                {writable && add}
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
