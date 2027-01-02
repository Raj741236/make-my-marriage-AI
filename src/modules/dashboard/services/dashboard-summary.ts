import type { Scope } from "../../events/services/event-access.ts";
import { daysUntilWedding } from "../utils/countdown.ts";

const empty = {
  draft: 0,
  upcoming: 0,
  ongoing: 0,
  past: 0,
  completed: 0,
  canceled: 0,
};
type Bucket = keyof typeof empty;
type Preview = {
  id: string;
  name: string;
  startAt: Date;
  endAt: Date;
  venue: string | null;
};
type Snapshot = {
  counts: { _id: Bucket; count: number }[];
  upcomingEvents: Preview[];
  ongoingEvents: Preview[];
  boundary: { next: Date }[];
};
function previews(bucket: "upcoming" | "ongoing") {
  return [
    { $match: { bucket } },
    { $limit: 3 },
    {
      $project: {
        _id: 0,
        id: { $toString: "$_id" },
        name: 1,
        startAt: 1,
        endAt: 1,
        venue: { $ifNull: ["$venue.name", null] },
      },
    },
  ];
}

export async function dashboardSummary(
  { Event, session, weddingId, wedding, timezone }: Scope,
  now = new Date(),
) {
  const [snapshot] = await Event.aggregate<Snapshot>([
    { $match: { weddingId } },
    { $sort: { startAt: 1, _id: 1 } },
    {
      $set: {
        bucket: {
          $switch: {
            branches: [
              { case: { $ne: ["$status", "scheduled"] }, then: "$status" },
              { case: { $lte: ["$endAt", now] }, then: "past" },
              { case: { $lte: ["$startAt", now] }, then: "ongoing" },
            ],
            default: "upcoming",
          },
        },
      },
    },
    {
      $facet: {
        counts: [{ $group: { _id: "$bucket", count: { $sum: 1 } } }],
        upcomingEvents: previews("upcoming"),
        ongoingEvents: previews("ongoing"),
        // Include changes beyond the three visible rows.
        boundary: [
          { $match: { bucket: { $in: ["ongoing", "upcoming"] } } },
          {
            $group: {
              _id: null,
              next: {
                $min: {
                  $cond: [
                    { $eq: ["$bucket", "ongoing"] },
                    "$endAt",
                    "$startAt",
                  ],
                },
              },
            },
          },
        ],
      },
    },
  ]).session(session);
  const events = { ...empty, total: 0 };
  for (const { _id, count } of snapshot.counts) {
    events[_id] = count;
    events.total += count;
  }
  return {
    wedding: {
      id: weddingId.toString(),
      ...wedding,
      timezone,
      daysRemaining: daysUntilWedding(wedding.weddingDate, timezone, now),
    },
    asOf: now,
    nextChangeAt: snapshot.boundary[0]?.next ?? null,
    events,
    ongoingEvents: snapshot.ongoingEvents,
    upcomingEvents: snapshot.upcomingEvents,
  };
}
