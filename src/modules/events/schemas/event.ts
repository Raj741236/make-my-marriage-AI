import { z } from "zod";
export const eventName = z
  .string()
  .trim()
  .min(1, "Enter an event name.")
  .max(100);
export const ceremonyCode = /^[a-z][a-z0-9_]{0,63}$/;
export const eventStatuses = [
  "draft",
  "scheduled",
  "completed",
  "canceled",
] as const;

// The onboarding schema currently allows only Asia/Kolkata.
export function weddingTime(date: string, time: string) {
  return new Date(date + "T" + time + ":00+05:30");
}
export function validateSchedule(
  start: Date | null | undefined,
  end: Date | null | undefined,
  deadline: Date | null | undefined,
  required: boolean,
) {
  const errors: Partial<
    Record<"startAt" | "endAt" | "rsvpDeadlineAt", string>
  > = {};
  if (required && !start) errors.startAt = "Required to schedule.";
  if (required && !end) errors.endAt = "Required to schedule.";
  if (start && end && end <= start)
    errors.endAt = "End must be after the start.";
  if (deadline && (!start || deadline > start))
    errors.rsvpDeadlineAt = "Choose a deadline at or before the event start.";
  return errors;
}
