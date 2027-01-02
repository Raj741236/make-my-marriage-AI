import { z } from "zod";
import type { traditions } from "@/modules/wedding/schemas/wedding";
export const templates: Record<keyof typeof traditions, string[]> = {
  telugu: [
    "Engagement",
    "Pellikuthuru",
    "Pellikoduku",
    "Mehendi",
    "Haldi Ceremony",
    "Wedding Ceremony",
    "Reception",
  ],
  kannada: [
    "Naandi",
    "Kashi Yatre",
    "Dhare Herdu",
    "Saptapadi",
    "Wedding Ceremony",
    "Reception",
  ],
  tamil: [
    "Vratham",
    "Oonjal",
    "Kashi Yatra",
    "Muhurtham",
    "Nalangu",
    "Reception",
  ],
  north_indian: [
    "Roka",
    "Mehendi",
    "Haldi Ceremony",
    "Sangeet",
    "Baraat",
    "Pheras",
    "Reception",
  ],
  muslim: ["Manjha", "Mehendi", "Nikah", "Rukhsati", "Walima"],
  christian: [
    "Engagement",
    "Rehearsal dinner",
    "Wedding Ceremony",
    "Reception",
  ],
};
const date = z.union([z.literal(""), z.iso.date()]);
const time = z.union([z.literal(""), z.iso.time({ precision: -1 })]);
export const schema = z
  .object({
    name: z.string().trim().min(1, "Enter an event name.").max(100),
    description: z.string().trim().max(1500),
    venue: z.string().trim().max(150),
    address: z.string().trim().max(400),
    dress: z.string().trim().max(150),
    map: z.union([
      z.literal(""),
      z.url({ protocol: /^https$/, error: "Enter a valid HTTPS map link." }),
    ]),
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
    if (!v.draft)
      for (const field of ["date", "start", "endDate", "end"] as const)
        if (!v[field]) issue(field, "Required to schedule.");
    if (
      v.date &&
      v.endDate &&
      (v.endDate < v.date ||
        (v.date === v.endDate && v.end && v.start && v.end <= v.start))
    )
      issue("end", "End must be after the start.");
    if (
      v.deadline &&
      (!v.date || !v.start || v.deadline > v.date + "T" + v.start)
    )
      issue("deadline", "Choose a deadline at or before the event start.");
  });
export type Fields = z.infer<typeof schema>;
export type Ceremony = Fields & {
  id: string;
  source?: string;
  banner?: string;
  closed?: "Canceled" | "Completed";
};
export function blank(name = ""): Fields {
  return {
    name,
    description: "",
    venue: "",
    address: "",
    dress: "",
    map: "",
    date: "",
    start: "",
    endDate: "",
    end: "",
    deadline: "",
    draft: true,
  };
}
export function today() {
  return new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Kolkata" });
}
export function dayLabel(day: string) {
  return new Date(day + "T12:00").toLocaleDateString("en-GB", {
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
  if (Date.parse(e.endDate + "T" + e.end + ":00+05:30") <= now) return "Past";
  return Date.parse(e.date + "T" + e.start + ":00+05:30") <= now
    ? "Ongoing"
    : "Upcoming";
}
export function examples(day: string) {
  const rows = [
    ["Engagement", "-10", "18:00", "20:00", "Lotus Hall"],
    ["Pellikuthuru", "-3", "10:00", "12:00", "Priya’s Home"],
    ["Mehendi", "-2", "16:00", "19:00", "Jasmine Courtyard"],
    ["Haldi Ceremony", "-1", "10:00", "12:00", "Garden Pavilion"],
    ["Wedding Ceremony", "0", "08:17", "11:00", "Lotus Hall"],
    ["Reception", "0", "18:00", "21:00", "Lotus Hall"],
    ["Welcome Dinner", "-2", "20:00", "22:00", "Garden Pavilion"],
  ];
  const events: Ceremony[] = rows.map(
    ([name, offset, start, end, venue], i) => {
      const date = new Date(Date.parse(day) + Number(offset) * 86400000)
        .toISOString()
        .slice(0, 10);
      return {
        ...blank(name),
        id: String(i),
        source: name,
        date,
        endDate: date,
        start,
        end,
        venue,
        draft: false,
        closed: i === 0 ? "Completed" : i === 6 ? "Canceled" : undefined,
        banner:
          i === 3
            ? "/images/landing/haldi.jpg"
            : i === 5
              ? "/images/landing/reception.jpg"
              : "/images/landing/ceremony.jpg",
      };
    },
  );
  return [...events, { ...blank("Family Brunch"), id: "brunch" }];
}
