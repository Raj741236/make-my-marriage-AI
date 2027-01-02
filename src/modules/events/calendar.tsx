import { ChevronLeft, ChevronRight } from "lucide-react";
import { dayLabel, today } from "./model";
import { secondary } from "./form";
import { Cards, type CardProps } from "./event-cards";
import { dateRange, shiftMonth, monthRange, calendarUrl } from "./schedule";

export function Calendar({
  day,
  unavailable,
  events,
  now,
  actions,
}: CardProps & { day: string; unavailable?: string }) {
  const month = day.slice(0, 7);
  const { from, to } = monthRange(month);
  const first = new Date(from + "T12:00Z");
  const days = Number(to.slice(-2));
  const current = today(now);
  function pick(date: string) {
    if (day !== date) window.history.pushState(null, "", calendarUrl(date));
  }
  const on = (date: string) =>
    events.filter((e) => dateRange(e, date) === "Today");
  return (
    <div className="grid lg:grid-cols-[1.2fr_1fr] gap-5">
      <section className="min-w-0 bg-card border border-border rounded-2xl p-2 sm:p-6">
        <div className="flex items-center justify-between mb-5">
          <button
            className={secondary}
            aria-label="Previous month"
            disabled={month === "0001-01"}
            onClick={() => pick(shiftMonth(month, -1))}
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
            disabled={month === "9999-12"}
            onClick={() => pick(shiftMonth(month, 1))}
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
                aria-current={date === current ? "date" : undefined}
                aria-label={
                  dayLabel(date) +
                  (unavailable
                    ? ""
                    : ", " + count + (count === 1 ? " event" : " events"))
                }
                aria-pressed={date === day}
                onClick={() => pick(date)}
                className="cursor-pointer rounded-lg relative min-h-12 md:min-h-16 aria-[current]:ring-2 aria-[current]:ring-inset aria-[current]:ring-primary hover:bg-accent/30 aria-pressed:bg-primary-container aria-pressed:text-white"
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
        <button className={secondary} onClick={() => pick(current)}>
          Today
        </button>
      </section>
      <section className="space-y-4">
        <h2 className="font-heading font-bold text-xl">{dayLabel(day)}</h2>
        {unavailable ? (
          <p role="status">{unavailable}</p>
        ) : !events.length ? (
          <p>No events this month.</p>
        ) : on(day).length ? (
          <Cards events={on(day)} now={now} actions={actions} />
        ) : (
          <p>No events on this date.</p>
        )}
      </section>
    </div>
  );
}
