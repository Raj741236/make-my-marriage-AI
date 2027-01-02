import { z } from "zod";
import { ApiError } from "../../../lib/api/errors.ts";
import { eventName, eventStatuses, ceremonyCode } from "./event.ts";

export function parse<T extends z.ZodType>(
  schema: T,
  value: unknown,
): z.output<T> {
  const result = schema.safeParse(value);
  if (!result.success)
    throw new ApiError("VALIDATION_ERROR", {
      details: result.error.issues.map((i) => ({
        field: i.path.join("."),
        message:
          i.code === "unrecognized_keys" ? "Unexpected fields." : i.message,
      })),
    });
  return result.data;
}
export const objectId = z.string().regex(/^[a-f0-9]{24}$/i);
const version = z.int().nonnegative();
export const versionBody = z.strictObject({ version });
export const deletionVersion = z
  .string()
  .regex(/^"(0|[1-9]\d*)"$/)
  .transform((s) => Number(s.slice(1, -1)))
  .pipe(version);
export const selection = z.strictObject({
  templateId: objectId,
  templateVersion: z.int().positive(),
  ceremonyCodes: z
    .array(z.string().regex(ceremonyCode))
    .min(1)
    .max(50)
    .refine((a) => new Set(a).size === a.length, "Choose each ceremony once."),
});
const optionalText = (length: number) =>
  z.string().trim().max(length).nullish();
const timestamp = z.iso
  .datetime({ offset: true })
  .pipe(z.coerce.date())
  .nullish();
const fields = {
  name: eventName,
  description: optionalText(1500),
  timezone: z.literal("Asia/Kolkata").optional(),
  startAt: timestamp,
  endAt: timestamp,
  rsvpDeadlineAt: timestamp,
  dressCode: optionalText(150),
  venue: z
    .strictObject({
      name: optionalText(150),
      address: optionalText(400),
      city: optionalText(100),
      state: optionalText(100),
      postalCode: optionalText(12),
      mapCoordinates: z
        .strictObject({
          latitude: z.number().min(-90).max(90),
          longitude: z.number().min(-180).max(180),
        })
        .nullish(),
    })
    .nullish(),
};
export const createBody = z.strictObject({
  ...fields,
  status: z.enum(["draft", "scheduled"]).default("draft"),
});
export const patchBody = z
  .strictObject({
    ...fields,
    name: eventName.optional(),
    version,
    status: z.enum(["scheduled", "draft", "completed"]).optional(),
  })
  .refine((v) => Object.keys(v).length > 1, "Provide a change.");
const day = z.iso.date().refine((s) => s >= "0001-01-01");
const range = { from: day, to: day };
export const calendarQuery = z
  .strictObject(range)
  .refine(
    (q) =>
      q.to >= q.from && Date.parse(q.to) - Date.parse(q.from) < 366 * 86400000,
    "Choose a range of up to 366 days.",
  );
const positive = z
  .string()
  .regex(/^[1-9]\d*$/)
  .transform(Number)
  .pipe(z.int().positive());
export const listQuery = z
  .strictObject({
    from: day.optional(),
    to: day.optional(),
    page: positive.pipe(z.number().max(1000000)).default(1),
    limit: positive.pipe(z.number().max(100)).default(50),
    search: z
      .string()
      .trim()
      .max(100)
      .refine((value) => !value.includes("\0"))
      .optional(),
    status: z.enum(eventStatuses).optional(),
    sortBy: z.enum(["startAt", "name", "createdAt"]).default("startAt"),
    sortOrder: z.enum(["asc", "desc"]).default("asc"),
  })
  .refine((q) => !q.from || !q.to || q.from <= q.to, "Invalid date range.");
export type ListQuery = z.infer<typeof listQuery>;
export type Selection = z.infer<typeof selection>;
export type CreateBody = z.infer<typeof createBody>;
export type PatchBody = z.infer<typeof patchBody>;
