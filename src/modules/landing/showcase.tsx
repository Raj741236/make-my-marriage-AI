"use client";
import Image from "next/image";
import { useState } from "react";
import { dashboard, events, guests, photos, vendors } from "./sample";

const tabs = [
  ["dashboard", "Wedding dashboard"],
  ["calendar", "Event calendar"],
  ["guests", "Guests & RSVP"],
  ["vendors", "Vendor shortlist"],
  ["gallery", "Photo gallery"],
] as const;
type PreviewTab = (typeof tabs)[number][0];
const stats = [
  [
    "Countdown",
    dashboard.days + " days",
    "Until the first celebration in Udaipur.",
  ],
  [
    "Checklist progress",
    dashboard.progress + "% complete",
    dashboard.completed + " of " + dashboard.tasks + " tasks done.",
  ],
  [
    "Confirmed guests",
    dashboard.confirmed + " / " + dashboard.totalGuests,
    dashboard.pending + " replies still to come.",
  ],
];
export function Showcase() {
  const [active, setActive] = useState<PreviewTab>("dashboard");
  return (
    <>
      <div
        role="tablist"
        aria-label="Wedding workspace previews"
        className="flex flex-wrap gap-2 mb-6"
      >
        {tabs.map(([id, label], i) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={"tab-" + id}
            aria-selected={id === active}
            aria-controls={"panel-" + id}
            tabIndex={id === active ? 0 : -1}
            className="interactive-button type-label-lg rounded-lg border bg-card px-3 sm:px-4 py-3 hover:border-primary hover:bg-muted aria-selected:border-primary-container aria-selected:bg-primary-container aria-selected:text-primary-foreground aria-selected:hover:bg-primary"
            onClick={() => setActive(id)}
            onKeyDown={(e) => {
              const next = new Map([
                ["ArrowRight", (i + 1) % tabs.length],
                ["ArrowLeft", (i + tabs.length - 1) % tabs.length],
                ["Home", 0],
                ["End", tabs.length - 1],
              ]).get(e.key);
              if (next === undefined) return;
              e.preventDefault();
              const nextId = tabs[next][0];
              setActive(nextId);
              document.getElementById("tab-" + nextId)?.focus();
            }}
          >
            {label}
          </button>
        ))}
      </div>
      {tabs.map(([id]) => (
        <div
          key={id}
          role="tabpanel"
          id={"panel-" + id}
          aria-labelledby={"tab-" + id}
          tabIndex={0}
          hidden={active !== id}
          className="bg-card shadow-ambient rounded-xl border p-4 sm:p-8"
        >
          {active === id && <Preview tab={id} />}
        </div>
      ))}
    </>
  );
}
function Preview({ tab }: { tab: PreviewTab }) {
  if (tab === "gallery")
    return (
      <div className="grid gap-4 md:grid-cols-3">
        {photos.map(([name, alt]) => (
          <Image
            key={name}
            src={"/images/landing/" + name + ".jpg"}
            alt={alt}
            width={1200}
            height={896}
            sizes="(min-width:768px) 360px, 90vw"
            className="w-full rounded-lg"
          />
        ))}
      </div>
    );
  if (tab === "guests")
    return (
      <ul className="divide-y divide-border">
        {guests.map(([name, invite, status]) => (
          <li
            key={name}
            className="flex items-center gap-2 justify-between py-3"
          >
            <div>
              <p className="font-medium">{name}</p>
              <p className="type-body-sm text-muted-foreground">{invite}</p>
            </div>
            <span className="type-label-md bg-muted text-primary rounded-full px-2 py-1">
              {status}
            </span>
          </li>
        ))}
      </ul>
    );
  const rows =
    tab === "dashboard"
      ? stats
      : tab === "calendar"
        ? events.map(([name, date, time, venue]) => [
            date + " · " + time,
            name,
            venue,
          ])
        : vendors.map(([name, category, city]) => [category, name, city]);
  return (
    <div
      className={
        tab === "calendar"
          ? "grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          : "grid gap-4 md:grid-cols-3"
      }
    >
      {rows.map(([label, value, detail]) => (
        <div
          key={value}
          className="bg-muted border rounded-xl p-5 text-muted-foreground type-body-sm"
        >
          <p>{label}</p>
          <p className="type-headline-sm text-tertiary my-2">{value}</p>
          <p>{detail}</p>
        </div>
      ))}
    </div>
  );
}
