import { isDeepStrictEqual } from "node:util";
import type { Connection, ClientSession } from "mongoose";
import { ready } from "../../../lib/ready-model.ts";
import { ceremonyTemplates } from "../data/ceremony-templates.ts";
import { ceremonyTemplateSchema } from "../models/ceremony-template.model.ts";

export function templateModel(db: Connection) {
  return ready(db, "CeremonyTemplate", ceremonyTemplateSchema);
}
export async function seedCeremonies(db: Connection, session?: ClientSession) {
  const Template = await templateModel(db);
  const counts = { created: 0, updated: 0, unchanged: 0 };
  for (const definition of ceremonyTemplates) {
    const existing = await Template.findOne({
      traditionCode: definition.traditionCode,
    }).session(session ?? null);
    if (!existing) {
      await new Template(definition).save({ session });
      counts.created++;
      continue;
    }
    const { name, ceremonies, isActive } = existing.toObject();
    if (
      name === definition.name &&
      isActive === definition.isActive &&
      isDeepStrictEqual(ceremonies, definition.ceremonies)
    ) {
      counts.unchanged++;
      continue;
    }
    existing.$where = { version: existing.version };
    existing.set({
      name: definition.name,
      isActive: definition.isActive,
      ceremonies: definition.ceremonies,
    });
    existing.version++;
    await existing.save({ session });
    counts.updated++;
  }
  return counts;
}
export async function activeTemplates(db: Connection, session?: ClientSession) {
  const Template = await templateModel(db);
  return Template.find({ isActive: true })
    .sort({ traditionCode: 1 })
    .session(session ?? null)
    .lean();
}
