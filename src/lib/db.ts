import mongoose, { type Connection } from "mongoose";

// Share the pending connection across requests and Next.js development reloads.
const cache = globalThis as typeof globalThis & {
  marriageDb?: { name: string; pending: Promise<Connection> };
};

export function connectDatabase(): Promise<Connection> {
  const name =
    process.env.NODE_ENV === "test" ||
    (process.env.NODE_ENV === "development" && process.env.MMM_E2E === "1")
      ? "mmm_test"
      : process.env.NODE_ENV === "development"
        ? "mmm_dev"
        : undefined;
  const uri = process.env.MONGODB_URI;
  const url = uri && URL.parse(uri);
  if (
    !name ||
    !uri ||
    !url ||
    url.protocol !== "mongodb+srv:" ||
    url.pathname !== "/" + name
  ) {
    throw new Error("Missing or mismatched MongoDB environment configuration.");
  }
  if (cache.marriageDb?.name === name) return cache.marriageDb.pending;

  const connection = mongoose.createConnection(uri, {
    serverSelectionTimeoutMS: 10000,
    maxPoolSize: 5,
  });
  const clear = () => {
    if (cache.marriageDb?.pending === pending) delete cache.marriageDb;
  };
  const pending = connection.asPromise().catch((error) => {
    clear();
    throw error;
  });
  connection.once("close", clear);
  cache.marriageDb = { name, pending };
  return pending;
}
