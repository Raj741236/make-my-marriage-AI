import { z } from "zod";
import { eventName, validateSchedule, weddingTime } from "./schemas/event.ts";
const date = z.union([z.literal(""), z.iso.date()]);
const time = z.union([z.literal(""), z.iso.time({ precision: -1 })]);
export const schema = z
  .object({
    name: eventName,
    description: z.string().trim().max(1500),
    venue: z.string().trim().max(150),
    address: z.string().trim().max(400),
    dress: z.string().trim().max(150),
    city: z.string().trim().max(100),
    state: z.string().trim().max(100),
    postalCode: z.string().trim().max(12),
    pinAction: z.enum(["auto", "clear", "replace"]).optional(),
    latitude: z.string().trim().optional(),
    longitude: z.string().trim().optional(),
    date,
    start: time,
    endDate: date,
    end: time,
    deadline: z.union([
      z.literal(""),
      z.iso.datetime({ local: true, precision: -1 }),
    ]),
    draft: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const issue = (field: string, message: string) =>
      ctx.addIssue({ code: "custom", path: [field], message });
    if (v.pinAction === "replace") {
      for (const [field, limit] of [
        ["latitude", 90],
        ["longitude", 180],
      ] as const) {
        const value = v[field];
        if (
          !value ||
          !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(value) ||
          Math.abs(Number(value)) > limit
        )
          issue(
            field,
            "Enter a number between -" + limit + " and " + limit + ".",
          );
      }
    }
    if (v.draft) {
      if (!!v.date !== !!v.start)
        issue(
          v.date ? "start" : "date",
          "Enter both start date and time, or leave both blank.",
        );
      if (!!v.endDate !== !!v.end)
        issue(
          v.endDate ? "end" : "endDate",
          "Enter both end date and time, or leave both blank.",
        );
    }
    const errors = validateSchedule(
      v.date && v.start ? weddingTime(v.date, v.start) : undefined,
      v.endDate && v.end ? weddingTime(v.endDate, v.end) : undefined,
      v.deadline
        ? weddingTime(v.deadline.slice(0, 10), v.deadline.slice(11, 16))
        : undefined,
      !v.draft,
    );
    if (errors.startAt)
      for (const field of ["date", "start"] as const)
        if (!v[field]) issue(field, errors.startAt);
    if (v.date && v.endDate && v.endDate < v.date)
      issue("endDate", "End date must be on or after the start date.");
    else if (errors.endAt) {
      if (!v.endDate) issue("endDate", errors.endAt);
      if (!v.end || v.endDate) issue("end", errors.endAt);
    }
    if (errors.rsvpDeadlineAt) issue("deadline", errors.rsvpDeadlineAt);
  });
export type Fields = z.infer<typeof schema>;
export type Ceremony = Fields & {
  id: string;
  source?: string;
  mapCoordinates?: { latitude: number; longitude: number };
  version: number;
  startInstant?: number;
  endInstant?: number;
  closed?: "Canceled" | "Completed";
};
export function blank(name = ""): Fields {
  return {
    name,
    description: "",
    venue: "",
    address: "",
    dress: "",
    city: "",
    state: "",
    postalCode: "",
    date: "",
    start: "",
    endDate: "",
    end: "",
    deadline: "",
    draft: true,
  };
}
export function today(now: number) {
  return new Date(now).toLocaleDateString("sv-SE", {
    timeZone: "Asia/Kolkata",
  });
}
export function dayLabel(day: string) {
  return new Date(day + "T12:00Z").toLocaleDateString("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}
export function clock(t: string) {
  return (
    (Number(t.slice(0, 2)) % 12 || 12) + t.slice(2) + (t < "12" ? " AM" : " PM")
  );
}
export function timing(e: Fields) {
  return e.draft
    ? "Date not scheduled"
    : dayLabel(e.date) +
        " · " +
        clock(e.start) +
        " – " +
        (e.endDate !== e.date ? dayLabel(e.endDate) + " · " : "") +
        clock(e.end) +
        " IST";
}
export function status(e: Ceremony, now: number) {
  if (e.closed) return e.closed;
  if (e.draft) return "Draft";
  if ((e.endInstant ?? weddingTime(e.endDate, e.end).getTime()) <= now)
    return "Past";
  return (e.startInstant ?? weddingTime(e.date, e.start).getTime()) <= now
    ? "Ongoing"
    : "Upcoming";
}
