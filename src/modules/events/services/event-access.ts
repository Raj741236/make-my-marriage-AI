import { Types, type Connection, type ClientSession } from "mongoose";
import { ready } from "../../../lib/ready-model.ts";
import { ApiError } from "../../../lib/api/errors.ts";
import { membershipSchema } from "../../wedding/models/membership.model.ts";
import { weddingModelSchema } from "../../wedding/models/wedding.model.ts";
import { eventSchema } from "../models/event.model.ts";
import { templateModel } from "./ceremony-templates.ts";

async function models(db: Connection) {
  const [Membership, Wedding, Event, Template] = await Promise.all([
    ready(db, "Membership", membershipSchema),
    ready(db, "Wedding", weddingModelSchema),
    ready(db, "Event", eventSchema),
    templateModel(db),
  ]);
  return { Membership, Wedding, Event, Template };
}
export type Scope = Pick<
  Awaited<ReturnType<typeof models>>,
  "Event" | "Template"
> & {
  db: Connection;
  session: ClientSession;
  weddingId: Types.ObjectId;
  actorId: Types.ObjectId;
  timezone: string;
  wedding: { title: string; weddingDate: string; state: string };
};

export async function withEvents(
  db: Connection,
  user: string,
  wedding: string,
  write: boolean,
  run: (scope: Scope) => Promise<unknown>,
) {
  const { Membership, Wedding, Event, Template } = await models(db);
  const actorId = new Types.ObjectId(user),
    weddingId = new Types.ObjectId(wedding);
  return db.transaction(
    async (session) => {
      // Recheck on every retry. Member removal uses the same wedding write.
      if (
        !(await Membership.exists({
          userId: actorId,
          weddingId,
          role: { $in: ["admin", "manager"] },
        }).session(session))
      )
        throw new ApiError("EVENT_FORBIDDEN");
      const row = await Wedding.findById(weddingId)
        .select("lifecycle timezone title weddingDate")
        .session(session)
        .lean();
      const lifecycle = row?.lifecycle;
      if (!row || !lifecycle) throw new ApiError("WEDDING_NOT_FOUND");
      if (
        lifecycle.state === "archived" &&
        lifecycle.archiveExpiresAt instanceof Date &&
        lifecycle.archiveExpiresAt.getTime() > Date.now()
      ) {
        if (write) throw new ApiError("EVENT_FORBIDDEN");
      } else if (!["active", "completed"].includes(lifecycle.state))
        throw new ApiError("WEDDING_NOT_FOUND");
      if (write)
        await Wedding.updateOne(
          { _id: weddingId },
          { $inc: { mutationSeq: 1 } },
          { session },
        );
      return run({
        db,
        session,
        weddingId,
        actorId,
        timezone: row.timezone,
        wedding: {
          title: row.title,
          weddingDate: row.weddingDate,
          state: lifecycle.state,
        },
        Event,
        Template,
      });
    },
    { readConcern: { level: "snapshot" } },
  );
}
