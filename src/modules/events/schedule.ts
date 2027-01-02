import { useSearchParams } from "next/navigation";
import { z } from "zod";
import { type Ceremony } from "./model";
import { weddingTime } from "./schemas/event";

export function validDay(value: string | null) {
  return value && value >= "0001-01-01" && z.iso.date().safeParse(value).success
    ? value
    : undefined;
}
export function calendarUrl(day: string) {
  return "/events?view=calendar&date=" + day;
}
export const statusFilters = [
  "Draft",
  "Scheduled",
  "Upcoming",
  "Ongoing",
  "Past",
  "Completed",
  "Canceled",
];
export function useScheduleRoute() {
  const params = useSearchParams();
  const requested = params.get("view");
  const view =
    requested === "calendar" || requested === "itinerary" ? requested : "list";
  const day = view === "calendar" ? validDay(params.get("date")) : undefined;
  const filter =
    view === "list"
      ? (statusFilters.find((s) => s.toLowerCase() === params.get("status")) ??
        "")
      : "";
  const suffix =
    view === "list"
      ? filter
        ? "?status=" + filter.toLowerCase()
        : ""
      : "?view=" + view + (day ? "&date=" + day : "");
  return { view, day, suffix, filter };
}
export function shiftMonth(month: string, delta: number) {
  const date = new Date(month + "-01T00:00:00Z");
  date.setUTCMonth(date.getUTCMonth() + delta);
  return date.toISOString().slice(0, 10);
}
export function monthRange(month: string) {
  const from = month + "-01";
  const end = new Date(from + "T00:00:00Z");
  end.setUTCMonth(end.getUTCMonth() + 1, 0);
  return { from, to: end.toISOString().slice(0, 10) };
}
// Times shown on cards are rounded to minutes. Compare the original instant
// so an event ending even one second after midnight occupies both days.
export function dateRange(event: Ceremony, day: string) {
  if (event.date > day) return "Future";
  if (
    event.endInstant !== undefined
      ? event.endInstant <= +weddingTime(day, "00:00")
      : event.endDate < day || (event.endDate === day && event.end === "00:00")
  )
    return "Past";
  return "Today";
}

export function reconcileMonth(
  events: Ceremony[],
  saved: Ceremony,
  month: string,
) {
  const { from, to } = monthRange(month);
  const rows = events.filter((e) => e.id !== saved.id);
  if (
    saved.draft ||
    saved.closed === "Canceled" ||
    saved.date > to ||
    dateRange(saved, from) === "Past"
  )
    return rows;
  // The selected month may have changed while the write was in flight.
  return [...rows, saved].sort(
    (a, b) =>
      (a.startInstant ?? 0) - (b.startInstant ?? 0) || a.id.localeCompare(b.id),
  );
}

export function groupDays(events: Ceremony[]) {
  const groups = new Map<string, Ceremony[]>();
  for (const event of events) {
    if (event.draft || event.closed === "Canceled") continue;
    const rows = groups.get(event.date) ?? [];
    rows.push(event);
    groups.set(event.date, rows);
  }
  return Array.from(groups)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(
      ([day, rows]) =>
        [
          day,
          rows.sort(
            (a, b) =>
              (a.startInstant ?? 0) - (b.startInstant ?? 0) ||
              a.start.localeCompare(b.start) ||
              a.id.localeCompare(b.id),
          ),
        ] as const,
    );
}
