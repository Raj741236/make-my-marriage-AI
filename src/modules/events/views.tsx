import Link from "next/link";
import type { Filters } from "./event-workspace";
import { CalendarDays, List, ListOrdered } from "lucide-react";
import { type Ceremony, status, today } from "./model";
import { control, secondary } from "./form";
import { Cards, type CardProps } from "./event-cards";
import { Calendar } from "./calendar";
import { Itinerary } from "./itinerary";
import { dateRange, useScheduleRoute } from "./schedule";
export function Views({
  events,
  view,
  unavailable,
  now,
  actions,
  filters,
  setFilters,
}: CardProps & {
  unavailable?: string;
  view: string;
  filters: Filters;
  setFilters: (value: Filters) => void;
}) {
  const { query, filter, range, sort } = filters;
  const current = today();
  const { day } = useScheduleRoute();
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
      <ViewTabs
        count={view === "list" ? list.length : events.length}
        unavailable={unavailable}
      />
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
      ) : view === "calendar" && day ? (
        <Calendar
          day={day}
          unavailable={unavailable}
          events={events}
          now={now}
          actions={actions}
        />
      ) : (
        <Itinerary events={events} now={now} actions={actions} />
      )}
    </div>
  );
}

export function ViewTabs({
  count,
  unavailable,
}: {
  count: number;
  unavailable?: string;
}) {
  const { view, suffix } = useScheduleRoute();
  return (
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
            label === "Calendar" && view === "calendar"
              ? "/events" + suffix
              : label === "List"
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
        {!unavailable && (
          <>
            {count} {count === 1 ? "event" : "events"}{" "}
            {view === "calendar" ? "this month" : "total"}
          </>
        )}
      </span>
    </nav>
  );
}
