import Link from "next/link";
import { CalendarDays, Clock, MapPin, Ellipsis } from "lucide-react";
import { type Ceremony, dayLabel, status, timing } from "./model";
import { useScheduleRoute } from "./schedule";
import { venueLabel } from "./event-mappers";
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
export type CardProps = {
  events: Ceremony[];
  now: number;
  actions?: (e: Ceremony) => void;
};
export function Cards({ events, now, actions }: CardProps) {
  const { suffix } = useScheduleRoute();
  return (
    <div className="grid gap-3">
      {events.map((e) => (
        <article
          key={e.id}
          className="flex items-center gap-1 sm:gap-4 rounded-2xl bg-card border border-border p-3 sm:p-5 hover:border-primary/60"
        >
          <Link
            className="flex items-center gap-5 flex-1 min-w-0"
            href={"/events/" + e.id + suffix}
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
                  {venueLabel(e)}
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
