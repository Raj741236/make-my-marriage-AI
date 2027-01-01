import type { Connection, Schema, InferSchemaType } from "mongoose";

// Wait for unique indexes before starting any transaction. Allow a fresh
// initialization attempt after a temporary Atlas outage.
export async function ready<S extends Schema>(
  db: Connection,
  name: string,
  schema: S,
) {
  const model = db.models[name]
    ? db.model<InferSchemaType<S>>(name)
    : db.model<InferSchemaType<S>>(name, schema);
  try {
    await model.init();
    return model;
  } catch (error) {
    if (db.models[name] === model) db.deleteModel(name);
    throw error;
  }
}
