import Link from "next/link";
import { useState } from "react";
import type { Filters } from "./event-workspace";
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  List,
  ListOrdered,
  Clock,
  MapPin,
  Ellipsis,
} from "lucide-react";
import { type Ceremony, dayLabel, status, timing, today } from "./model";
import { control, secondary, panel } from "./form";
export function Badge({ event, now }: { event: Ceremony; now: number }) {
  const state = status(event, now);
  const colors = {
    Draft: "bg-amber-50 text-amber-900",
    Past: "bg-muted",
    Completed: "bg-emerald-50 text-emerald-900",
    Canceled: "bg-red-50 text-red-900",
    Upcoming: "bg-accent/40 text-primary",
    Ongoing: "bg-green-100 text-green-900",
  };
  return (
    <span
      className={
        "inline-block rounded-full px-3 py-1 text-xs font-semibold " +
        colors[state]
      }
    >
      {state}
    </span>
  );
}
type Props = {
  events: Ceremony[];
  now: number;
  actions?: (e: Ceremony) => void;
};
function Cards({ events, now, actions }: Props) {
  return (
    <div className="grid gap-3">
      {events.map((e) => (
        <article
          key={e.id}
          className="flex items-center gap-1 sm:gap-4 rounded-2xl bg-card border border-border p-3 sm:p-5 hover:border-primary/60"
        >
          <Link
            className="flex items-center gap-5 flex-1 min-w-0"
            href={"/events/" + e.id}
          >
            <span className="hidden sm:grid place-content-center text-center size-16 shrink-0 bg-accent/25 rounded-xl text-primary font-bold text-xl">
              {e.draft ? (
                <CalendarDays />
              ) : (
                <>
                  {e.date.slice(-2)}
                  <small className="text-xs uppercase">
                    {dayLabel(e.date).split(" ")[2]}
                  </small>
                </>
              )}
            </span>
            <div>
              <div className="flex gap-2 items-center flex-wrap">
                <h3 className="font-heading font-bold text-lg">{e.name}</h3>
                <Badge event={e} now={now} />
              </div>
              <div className="mt-2 text-sm text-muted-foreground flex flex-wrap gap-x-5 gap-y-2">
                <span>
                  <Clock className="inline mr-1" size={15} />
                  {timing(e)}
                </span>
                <span>
                  <MapPin className="inline mr-1" size={15} />
                  {e.venue || "Venue not added"}
                </span>
              </div>
            </div>
          </Link>
          {actions && e.draft && !e.closed && (
            <Link
              className="hidden md:block text-primary font-semibold"
              href={"/events/" + e.id + "/edit"}
            >
              Finish scheduling
            </Link>
          )}
          {actions && (
            <button
              className="cursor-pointer size-11 shrink-0 grid place-content-center text-primary"
              aria-label={"Actions for " + e.name}
              onClick={() => actions(e)}
            >
              <Ellipsis />
            </button>
          )}
        </article>
      ))}
    </div>
  );
}
// Scheduled events occupy [start, end) in the wedding's local time.
function dateRange(event: Ceremony, day: string) {
  if (event.date > day) return "Future";
  if (event.endDate < day || (event.endDate === day && event.end === "00:00"))
    return "Past";
  return "Today";
}

function Calendar({ events, now, actions }: Props) {
  const [day, pick] = useState(
    () =>
      events.find((e) => e.date >= today())?.date ??
      events.at(-1)?.date ??
      today(),
  );
  const month = day.slice(0, 7);
  const first = new Date(month + "-01T12:00Z");
  const shift = (delta: number) =>
    new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + delta, 1))
      .toISOString()
      .slice(0, 10);
  const days = new Date(Date.parse(shift(1)) - 86400000).getUTCDate();
  const on = (date: string) =>
    events.filter((e) => dateRange(e, date) === "Today");
  return (
    <div className="grid lg:grid-cols-[1.2fr_1fr] gap-5">
      <section className="min-w-0 bg-card border border-border rounded-2xl p-2 sm:p-6">
        <div className="flex items-center justify-between mb-5">
          <button
            className={secondary}
            aria-label="Previous month"
            onClick={() => pick(shift(-1))}
          >
            <ChevronLeft />
          </button>
          <h2 className="font-heading text-lg font-bold">
            {first.toLocaleDateString("en-GB", {
              month: "long",
              year: "numeric",
              timeZone: "UTC",
            })}
          </h2>
          <button
            className={secondary}
            aria-label="Next month"
            onClick={() => pick(shift(1))}
          >
            <ChevronRight />
          </button>
        </div>
        <div className="grid grid-cols-7 text-center gap-y-1">
          {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((d) => (
            <span className="text-xs text-muted-foreground" key={d}>
              {d}
            </span>
          ))}
          {Array.from({ length: first.getUTCDay() }, (_, i) => (
            <span key={"pad" + i} />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const date = month + "-" + String(i + 1).padStart(2, "0");
            const count = on(date).length;
            return (
              <button
                key={date}
                aria-label={dayLabel(date) + ", " + count + " events"}
                aria-pressed={date === day}
                onClick={() => pick(date)}
                className="cursor-pointer rounded-lg relative min-h-12 md:min-h-16 hover:bg-accent/30 aria-pressed:bg-primary-container aria-pressed:text-white"
              >
                {i + 1}
                {count > 0 && (
                  <span
                    aria-hidden
                    className="absolute inset-x-0 bottom-1 text-xs tracking-wide"
                  >
                    {"●".repeat(Math.min(count, 3))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        <button className={secondary} onClick={() => pick(today())}>
          Today
        </button>
      </section>
      <section className="space-y-4">
        <h2 className="font-heading font-bold text-xl">{dayLabel(day)}</h2>
        {on(day).length ? (
          <Cards events={on(day)} now={now} actions={actions} />
        ) : (
          <p>No events on this date.</p>
        )}
      </section>
    </div>
  );
}
export function Views({
  events,
  view,
  now,
  actions,
  filters,
  setFilters,
}: Props & {
  view: string;
  filters: Filters;
  setFilters: (value: Filters) => void;
}) {
  const { query, filter, range, sort } = filters;
  const current = today();
  const ordered = [...events].sort((a, b) =>
    (a.date + a.start).localeCompare(b.date + b.start),
  );
  const scheduled = ordered.filter((e) => !e.draft && e.closed !== "Canceled");
  const list = events.filter(
    (e) =>
      (!filter ||
        (filter === "Scheduled"
          ? !e.draft && !e.closed
          : status(e, now) === filter)) &&
      (!range || (!e.draft && dateRange(e, current) === range)),
  );
  function group(e: Ceremony) {
    const s = status(e, now);
    if (s === "Canceled") return "Canceled events";
    if (e.draft) return "Needs scheduling";
    if (s === "Completed" || s === "Past") return "Past and completed events";
    return e.date <= current ? "Happening today" : "Upcoming events";
  }
  function section(title: string, rows: Ceremony[]) {
    return rows.length ? (
      <section key={title} className="space-y-3">
        <h2 className="font-heading text-xl font-bold">
          {title}{" "}
          <small className="text-sm font-normal text-muted-foreground ml-2">
            {rows.length} {rows.length === 1 ? "event" : "events"}
          </small>
        </h2>
        <Cards events={rows} now={now} actions={actions} />
      </section>
    ) : null;
  }
  return (
    <div className="space-y-7">
      <nav
        aria-label="Event views"
        className="flex flex-wrap gap-2 items-center border-b border-border"
      >
        {(
          [
            ["List", List],
            ["Itinerary", ListOrdered],
            ["Calendar", CalendarDays],
          ] as const
        ).map(([label, Icon]) => (
          <Link
            key={label}
            href={
              label === "List"
                ? "/events"
                : "/events?view=" + label.toLowerCase()
            }
            aria-current={view === label.toLowerCase() ? "page" : undefined}
            className="flex gap-2 items-center text-sm py-3 sm:px-4 font-semibold border-b-2 border-transparent text-muted-foreground aria-[current]:border-primary aria-[current]:text-primary"
          >
            <Icon className="hidden min-[375px]:block" size={17} />
            {label}
          </Link>
        ))}
        <span className="ml-auto text-sm text-muted-foreground hidden sm:block">
          {events.length} events total
        </span>
      </nav>
      {view === "list" ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[2fr_1fr_1fr_1fr_auto]">
            <input
              type="search"
              maxLength={100}
              className={control}
              aria-label="Search events"
              placeholder="Search events or venues"
              value={query}
              onChange={(e) =>
                setFilters({ ...filters, query: e.target.value })
              }
            />
            <select
              className={control}
              aria-label="Status"
              value={filter}
              onChange={(e) =>
                setFilters({ ...filters, filter: e.target.value })
              }
            >
              <option value="">All statuses</option>
              {[
                "Draft",
                "Scheduled",
                "Upcoming",
                "Ongoing",
                "Past",
                "Completed",
                "Canceled",
              ].map((s) => (
                <option key={s}>{s}</option>
              ))}
            </select>
            <select
              className={control}
              aria-label="Dates"
              value={range}
              onChange={(e) =>
                setFilters({ ...filters, range: e.target.value })
              }
            >
              <option value="">All dates</option>
              <option>Today</option>
              <option>Future</option>
              <option>Past</option>
            </select>
            <select
              className={control}
              aria-label="Sort by"
              value={sort}
              onChange={(e) => setFilters({ ...filters, sort: e.target.value })}
            >
              <option>Date</option>
              <option>Newest first</option>
              <option>Name</option>
            </select>
            <button
              className={secondary}
              onClick={() => {
                setFilters({ query: "", filter: "", range: "", sort: "Date" });
              }}
            >
              Clear filters
            </button>
          </div>
          {!list.length && <p role="status">No matching events.</p>}
          {[
            "Needs scheduling",
            "Happening today",
            "Upcoming events",
            "Past and completed events",
            "Canceled events",
          ].map((title) =>
            section(
              title,
              list.filter((e) => group(e) === title),
            ),
          )}
        </>
      ) : !scheduled.length ? (
        <p className={panel}>Schedule an event to see it here.</p>
      ) : view === "calendar" ? (
        <Calendar events={scheduled} now={now} actions={actions} />
      ) : (
        <div className="space-y-7 pl-4 border-l-2 border-accent">
          {Array.from(new Set(scheduled.map((e) => e.date))).map((day, i) =>
            section(
              "Day " + (i + 1) + " · " + dayLabel(day),
              scheduled.filter((e) => e.date === day),
            ),
          )}
        </div>
      )}
    </div>
  );
}
