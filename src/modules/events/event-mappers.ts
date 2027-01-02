import { z } from "zod";
import { eventStatuses, weddingTime } from "./schemas/event";
import type { Fields, Ceremony } from "./model";
const text = z.string().nullish();
const stamp = z.iso.datetime().nullish();
const record = z.object({
  id: z.string().regex(/^[a-f0-9]{24}$/),
  version: z.int().nonnegative(),
  name: z.string(),
  description: text,
  templateCeremonyCode: text,
  startAt: stamp,
  endAt: stamp,
  rsvpDeadlineAt: stamp,
  status: z.enum(eventStatuses),
  dressCode: text,
  venue: z
    .object({
      name: text,
      address: text,
      city: text,
      state: text,
      postalCode: text,
      mapCoordinates: z
        .object({ latitude: z.number(), longitude: z.number() })
        .nullish(),
    })
    .nullish(),
});
const ist = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function local(value?: string | null) {
  return value ? ist.format(new Date(value)).replace(" ", "T") : "";
}
export function fromApi(value: unknown): Ceremony {
  const e = record.parse(value),
    start = local(e.startAt),
    end = local(e.endAt);
  return {
    id: e.id,
    startInstant: e.startAt ? Date.parse(e.startAt) : undefined,
    endInstant: e.endAt ? Date.parse(e.endAt) : undefined,
    version: e.version,
    name: e.name,
    source: e.templateCeremonyCode ?? undefined,
    description: e.description ?? "",
    date: start.slice(0, 10),
    start: start.slice(11),
    endDate: end.slice(0, 10),
    end: end.slice(11),
    deadline: local(e.rsvpDeadlineAt),
    venue: e.venue?.name ?? "",
    mapCoordinates: e.venue?.mapCoordinates ?? undefined,
    address: e.venue?.address ?? "",
    city: e.venue?.city ?? "",
    state: e.venue?.state ?? "",
    postalCode: e.venue?.postalCode ?? "",
    dress: e.dressCode ?? "",
    draft: e.status === "draft",
    closed:
      e.status === "canceled"
        ? "Canceled"
        : e.status === "completed"
          ? "Completed"
          : undefined,
  };
}
export function toApi(f: Fields, previous?: Ceremony) {
  // Compare with the form's original snapshot. The API merges venue fields
  // and keeps the original precision of timestamps omitted from a PATCH.
  const body: Record<string, unknown> = previous
    ? { version: previous.version }
    : {};
  if (f.name !== previous?.name) body.name = f.name;
  if (f.description !== previous?.description)
    body.description = f.description || null;
  if (f.dress !== previous?.dress) body.dressCode = f.dress || null;
  if (f.draft !== previous?.draft)
    body.status = f.draft ? "draft" : "scheduled";
  const venue: Record<string, string | null | Ceremony["mapCoordinates"]> = {};
  for (const key of [
    "venue",
    "address",
    "city",
    "state",
    "postalCode",
  ] as const) {
    if (f[key] !== (previous?.[key] ?? ""))
      venue[key === "venue" ? "name" : key] = f[key] || null;
  }
  if (f.pinAction === "replace")
    venue.mapCoordinates = {
      latitude: Number(f.latitude),
      longitude: Number(f.longitude),
    };
  else if (
    previous?.mapCoordinates &&
    (f.pinAction === "clear" || Object.keys(venue).length)
  )
    venue.mapCoordinates = null;
  if (Object.keys(venue).length) body.venue = venue;
  if (f.date !== previous?.date || f.start !== previous?.start)
    body.startAt =
      f.date && f.start ? weddingTime(f.date, f.start).toISOString() : null;
  if (f.endDate !== previous?.endDate || f.end !== previous?.end)
    body.endAt =
      f.endDate && f.end ? weddingTime(f.endDate, f.end).toISOString() : null;
  if (f.deadline !== previous?.deadline)
    body.rsvpDeadlineAt = f.deadline
      ? weddingTime(f.deadline.slice(0, 10), f.deadline.slice(11)).toISOString()
      : null;
  return body;
}
export function address(e: Fields) {
  return [e.address, e.city, e.state, e.postalCode].filter(Boolean).join(", ");
}
export function venueLabel(e: Ceremony) {
  return (
    e.venue ||
    address(e) ||
    (e.mapCoordinates ? "Map location" : "Venue not added")
  );
}
export function mapsUrl(e: Ceremony) {
  const point = e.mapCoordinates;
  const query = point
    ? point.latitude + "," + point.longitude
    : [e.venue, address(e)].filter(Boolean).join(", ");
  return query
    ? "https://www.google.com/maps/search/?api=1&query=" +
        encodeURIComponent(query)
    : undefined;
}
