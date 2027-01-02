import { connectDatabase } from "../src/lib/db.ts";
import {
  seedCeremonies,
  templateModel,
} from "../src/modules/events/services/ceremony-templates.ts";
import { eventSchema } from "../src/modules/events/models/event.model.ts";
import { ready } from "../src/lib/ready-model.ts";
import { parseEnv } from "node:util";
import { readFileSync } from "node:fs";

async function run() {
  const { MONGODB_URI } = parseEnv(readFileSync(".env.local", "utf8"));
  const url = MONGODB_URI && URL.parse(MONGODB_URI);
  if (
    !url ||
    url.pathname !== "/mmm_dev" ||
    Array.from(url.searchParams.keys()).some(
      (key) => key.toLowerCase() === "dbname",
    )
  )
    throw new Error("Expected mmm_dev in .env.local");
  Object.assign(process.env, { NODE_ENV: "development" });
  process.env.MMM_E2E = "0";
  process.env.MONGODB_URI = MONGODB_URI;
  const db = await connectDatabase();
  try {
    if (db.name !== "mmm_dev") throw new Error("Unexpected database");
    await Promise.all([templateModel(db), ready(db, "Event", eventSchema)]);
    const counts = await db.transaction((session) =>
      seedCeremonies(db, session),
    );
    console.log("mmm_dev ceremony templates", counts);
  } finally {
    await db.close();
  }
}
run().catch((error) => {
  console.error(
    "Ceremony seed failed. Check .env.local and development database access.",
    error.name,
    error.code,
  );
  process.exitCode = 1;
});
