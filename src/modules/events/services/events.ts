import { ApiError } from "../../../lib/api/errors.ts";
import { PageResult } from "../../../lib/api/response.ts";
import { weddingTime } from "../schemas/event.ts";
import type {
  ListQuery,
  Selection,
  CreateBody,
  PatchBody,
} from "../schemas/event-api.ts";
import type { Scope } from "./event-access.ts";

type EventDoc = InstanceType<Scope["Event"]>;
type TemplateDoc = InstanceType<Scope["Template"]>;
function dto(e: EventDoc) {
  const {
    name,
    description,
    templateId,
    templateCeremonyCode,
    startAt,
    endAt,
    timezone,
    dressCode,
    bannerMediaId,
    rsvpDeadlineAt,
    status,
    canceledAt,
    createdAt,
    updatedAt,
  } = e;
  return {
    id: e.id,
    name,
    description,
    templateId,
    templateCeremonyCode,
    startAt,
    endAt,
    timezone,
    venue: e.toObject().venue,
    dressCode,
    bannerMediaId,
    rsvpDeadlineAt,
    status,
    canceledAt,
    version: e.get("version"),
    createdAt,
    updatedAt,
  };
}
function templateDto(t: TemplateDoc) {
  return {
    id: t.id,
    name: t.name,
    description: t.description,
    traditionCode: t.traditionCode,
    version: t.version,
    ceremonies: t.ceremonies
      .map(({ name, code, displayOrder, defaultDurationMinutes }) => ({
        name,
        code,
        displayOrder,
        defaultDurationMinutes,
      }))
      .sort((a, b) => a.displayOrder - b.displayOrder),
  };
}
async function template({ Template, session }: Scope, id: string) {
  const item = await Template.findOne({ _id: id, isActive: true }).session(
    session,
  );
  if (!item) throw new ApiError("TEMPLATE_NOT_FOUND");
  return templateDto(item);
}
export async function templates(scope: Scope, id?: string) {
  if (id) return template(scope, id);
  return (
    await scope.Template.find({ isActive: true })
      .sort({ traditionCode: 1 })
      .session(scope.session)
  ).map(templateDto);
}
export async function fromTemplate(scope: Scope, input: Selection) {
  const { Event, session, weddingId, actorId, timezone } = scope;
  const t = await template(scope, input.templateId);
  if (t.version !== input.templateVersion)
    throw new ApiError("TEMPLATE_CONFLICT");
  const items = t.ceremonies.filter((c) =>
    input.ceremonyCodes.includes(c.code),
  );
  if (items.length !== input.ceremonyCodes.length)
    throw new ApiError("VALIDATION_ERROR");
  // All imports for this wedding serialize through mutationSeq. Codes survive renames.
  if (
    await Event.exists({
      weddingId,
      templateCeremonyCode: { $in: input.ceremonyCodes },
    }).session(session)
  )
    throw new ApiError("TEMPLATE_CONFLICT");
  const drafts = [];
  for (const item of items) {
    const draft = new Event({
      weddingId,
      createdByUserId: actorId,
      timezone,
      templateId: t.id,
      templateCeremonyCode: item.code,
      name: item.name,
    });
    drafts.push(dto(await draft.save({ session })));
  }
  return drafts;
}
export async function createEvent(
  { Event, session, weddingId, actorId, timezone }: Scope,
  input: CreateBody,
) {
  const event = new Event({
    ...input,
    venue: input.venue ?? undefined,
    timezone,
    weddingId,
    createdByUserId: actorId,
  });
  return dto(await event.save({ session }));
}
async function find({ Event, weddingId, session }: Scope, id: string) {
  const event = await Event.findOne({ _id: id, weddingId }).session(session);
  if (!event) throw new ApiError("EVENT_NOT_FOUND");
  return event;
}
export async function details(scope: Scope, id: string) {
  return dto(await find(scope, id));
}
// Local dates include the whole last day. Midnight itself belongs to the next day.
function overlap({ from, to }: { from?: string; to?: string }) {
  return {
    ...(from ? { endAt: { $gt: weddingTime(from, "00:00") } } : {}),
    ...(to
      ? { startAt: { $lt: new Date(+weddingTime(to, "00:00") + 86400000) } }
      : {}),
  };
}
export async function calendar(
  { Event, weddingId, session }: Scope,
  range: { from: string; to: string },
) {
  const rows = await Event.find({
    weddingId,
    ...overlap(range),
    status: { $in: ["scheduled", "completed"] },
  })
    .sort({ startAt: 1, _id: 1 })
    .session(session);
  return rows.map(dto);
}
export async function listEvents(
  { Event, weddingId, session }: Scope,
  q: ListQuery,
) {
  const search = q.search
    ? new RegExp(q.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i")
    : undefined;
  const filter = {
    weddingId,
    ...overlap(q),
    // A draft can have tentative times, but it never belongs to a date range.
    ...(q.from || q.to
      ? { $and: [{ status: { $ne: "draft" as const } }] }
      : {}),
    ...(q.status ? { status: q.status } : {}),
    ...(search
      ? {
          $or: [
            { name: search },
            { "venue.name": search },
            { "venue.address": search },
          ],
        }
      : {}),
  };
  const { page, limit } = q;
  const direction = q.sortOrder === "asc" ? 1 : -1;
  const totalItems = await Event.countDocuments(filter).session(session);
  const rows = await Event.find(filter)
    .sort({ [q.sortBy]: direction, _id: direction })
    .skip((page - 1) * limit)
    .limit(limit)
    .session(session);
  const totalPages = Math.ceil(totalItems / limit);
  return new PageResult(rows.map(dto), {
    page,
    limit,
    totalItems,
    totalPages,
    hasNextPage: page < totalPages,
  });
}

async function assertDeletable(
  { db, weddingId, session }: Scope,
  event: EventDoc,
) {
  if (event.bannerMediaId) throw new ApiError("EVENT_LINKED");
  const eventId = event._id;
  // Do not silently orphan future modules' data. Their own cleanup rules come later.
  for (const collection of [
    "website_settings",
    "tasks",
    "expenses",
    "event_attendance",
    "event_videos",
    "reminder_rules",
    "albums",
    "media",
    "jobs",
  ]) {
    const link =
      collection === "website_settings"
        ? { publicEventIds: eventId }
        : collection === "jobs"
          ? { "payload.eventId": eventId }
          : { eventId };
    if (
      await db
        .collection(collection)
        .findOne({ weddingId, ...link }, { session, projection: { _id: 1 } })
    )
      throw new ApiError("EVENT_LINKED");
  }
}
type Change =
  | { action: "delete" | "cancel"; version: number }
  | { action: "edit"; input: PatchBody };
export async function changeEvent(scope: Scope, id: string, change: Change) {
  const event = await find(scope, id);
  const version =
    change.action === "edit" ? change.input.version : change.version;
  if (event.get("version") !== version) throw new ApiError("EVENT_CONFLICT");
  if (change.action === "delete") {
    await assertDeletable(scope, event);
    const result = await scope.Event.deleteOne(
      { _id: event._id, weddingId: scope.weddingId, version },
      { session: scope.session },
    );
    if (!result.deletedCount) throw new ApiError("EVENT_CONFLICT");
    return;
  }
  if (change.action === "cancel") {
    if (event.status !== "scheduled") throw new ApiError("EVENT_CONFLICT");
    event.status = "canceled";
    event.canceledAt = new Date();
  } else if (change.action === "edit") {
    const { venue, status, ...fields } = change.input;
    if (
      event.status === "completed" ||
      event.status === "canceled" ||
      (event.status === "draft" && status === "completed") ||
      (event.status === "scheduled" && status === "draft")
    )
      throw new ApiError("EVENT_CONFLICT");
    for (const [key, value] of Object.entries(fields))
      if (key !== "version") event.set(key, value);
    if (status) event.status = status;
    if (venue === null) event.set("venue", undefined);
    else if (venue) {
      // A pin belongs to the previous location unless the caller supplies one.
      if (
        venue.mapCoordinates === undefined &&
        event.venue?.mapCoordinates &&
        Object.entries(venue).some(
          ([key, value]) => (event.get("venue." + key) ?? "") !== (value ?? ""),
        )
      )
        event.set("venue.mapCoordinates", null);
      for (const [key, value] of Object.entries(venue))
        event.set("venue." + key, value);
    }
  }
  event.updatedByUserId = scope.actorId;
  return dto(await event.save({ session: scope.session }));
}
