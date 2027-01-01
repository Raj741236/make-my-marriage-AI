import Image from "next/image";
import { CalendarDays, Flower2, MapPin } from "lucide-react";
import type { SavedWedding } from "@/modules/wedding/api/wedding";
import { traditions } from "@/modules/wedding/schemas/wedding";
import { WeddingCountdown } from "./wedding-countdown";

export function WeddingOverview({
  wedding,
  days,
}: {
  wedding: SavedWedding;
  days: number;
}) {
  const { title, location, weddingDate, traditionCode, state } = wedding;
  const details = [
    {
      label: "Wedding Date",
      icon: CalendarDays,
      value: (
        <time dateTime={weddingDate}>
          {new Date(weddingDate).toLocaleDateString("en-GB", {
            dateStyle: "long",
            timeZone: "UTC",
          })}
        </time>
      ),
    },
    {
      label: "Location",
      icon: MapPin,
      value: location.city + ", " + location.state,
    },
    {
      label: "Wedding Tradition",
      icon: Flower2,
      value: traditions[traditionCode as keyof typeof traditions],
    },
  ];
  return (
    <section
      aria-labelledby="wedding-title"
      className="grid lg:grid-cols-[55%_45%] overflow-hidden rounded-xl bg-card border border-border shadow-ambient"
    >
      <div className="relative h-56 sm:h-80 lg:h-auto lg:min-h-[440px] bg-muted">
        <Image
          src="/images/dashboard/wedding-couple.webp"
          alt=""
          fill
          loading="eager"
          sizes="(min-width: 1280px) 670px, (min-width: 1024px) 55vw, 100vw"
          className="object-cover object-[60%_center]"
        />
      </div>
      <div className="min-w-0 p-5 sm:p-8 lg:p-10 self-center">
        <p className="type-label-md uppercase tracking-widest text-secondary">
          Your wedding
        </p>
        <h2
          id="wedding-title"
          className="text-primary font-heading text-2xl font-semibold lg:type-headline-md mt-2"
        >
          {title}
        </h2>
        <WeddingCountdown days={days} state={state} />
        <dl className="mt-5 border-t border-border pt-3 lg:mt-7 lg:pt-7 divide-y divide-border/60 lg:divide-y-0 lg:space-y-5">
          {details.map(({ label, icon: Icon, value }) => (
            <div key={label} className="relative pl-9 lg:pl-13 py-2 lg:py-0">
              <dt className="text-xs text-muted-foreground font-medium">
                <span className="absolute left-0 top-1/2 -translate-y-1/2 text-secondary lg:grid lg:size-9 lg:place-items-center lg:rounded-lg lg:bg-muted">
                  <Icon size={20} aria-hidden />
                </span>
                {label}
              </dt>
              <dd className="type-label-lg mt-0.5 lg:text-base">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
