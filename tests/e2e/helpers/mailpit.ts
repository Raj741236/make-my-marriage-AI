import { expect } from "@playwright/test";
export const inbox = "http://127.0.0.1:8025/api/v1/";
type Message = { ID: string; Subject: string; To: { Address: string }[] };
export async function messages(email: string) {
  const result = await fetch(
    inbox + "search?query=" + encodeURIComponent("to:" + email),
  );
  if (!result.ok) throw Error("Mailpit search failed");
  const list: Message[] = (await result.json()).messages;
  return list.filter((m) => m.To.length === 1 && m.To[0].Address === email);
}
export async function clearMail(email: string) {
  const IDs = (await messages(email)).map((m) => m.ID);
  // Mailpit interprets an empty list as delete ALL.
  if (!IDs.length) return;
  if (!IDs.every((id) => typeof id === "string" && id.length > 0))
    throw Error("Invalid message ID");
  const result = await fetch(inbox + "messages", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ IDs }),
  });
  expect(result.ok).toBe(true);
  expect((await messages(email)).length).toBe(0);
}
