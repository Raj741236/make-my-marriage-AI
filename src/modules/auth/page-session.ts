import { cookies } from "next/headers";
import { connectDatabase } from "@/lib/db";
import { currentSession, sessionCookie, validToken } from "./services/session";

export async function pageSession() {
  const token = (await cookies()).get(sessionCookie)?.value;
  if (!validToken(token)) return null;
  try {
    return await currentSession(await connectDatabase(), token);
  } catch {
    // The public homepage stays usable during an outage. Never grant access on failure.
    return null;
  }
}
