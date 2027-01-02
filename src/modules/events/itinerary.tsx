import { Cards, type CardProps } from "./event-cards";
import { dayLabel } from "./model";
import { panel } from "./form";
import { groupDays } from "./schedule";
export function Itinerary({ events, now, actions }: CardProps) {
  const groups = groupDays(events);
  if (!groups.length)
    return <p className={panel}>Schedule an event to see it here.</p>;
  return (
    <div className="space-y-7 pl-4 border-l-2 border-accent">
      {groups.map(([day, rows], i) => (
        <section key={day} className="space-y-3">
          <h2 className="font-heading text-xl font-bold">
            Day {i + 1} · {dayLabel(day)}{" "}
            <small className="text-sm font-normal text-muted-foreground ml-2">
              {rows.length} {rows.length === 1 ? "event" : "events"}
            </small>
          </h2>
          <Cards events={rows} now={now} actions={actions} />
        </section>
      ))}
    </div>
  );
}
