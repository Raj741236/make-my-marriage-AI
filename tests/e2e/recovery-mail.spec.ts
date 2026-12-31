import {
  issueRecovery,
  resetPassword,
  checkLink,
} from "../../src/modules/auth/services/password-recovery";
import { recoveryModel } from "../../src/modules/auth/models/recovery-token.model";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { test, expect } from "@playwright/test";
import { testUri } from "./database";
import { registerUser } from "../../src/modules/auth/services/credentials";

const inbox = "http://127.0.0.1:8025/api/v1/";
type Message = { ID: string; Subject: string; To: { Address: string }[] };
async function messages(email: string) {
  const result = await fetch(
    inbox + "search?query=" + encodeURIComponent("to:" + email),
  );
  if (!result.ok) throw Error("Mailpit search failed");
  const list: Message[] = (await result.json()).messages;
  return list.filter((m) => m.To.length === 1 && m.To[0].Address === email);
}
async function clearMail(email: string) {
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

test("Mailpit resets a real account once and invalidates the old session", async ({
  page,
  request,
  baseURL,
}) => {
  test.setTimeout(120000);
  const email = randomUUID() + "@example.com";
  const password = randomUUID();
  const newPassword = randomUUID();
  const headers = { origin: baseURL!, "x-mmm-request": "1" };
  const api = "/api/v1/auth/";
  const db = await mongoose
    .createConnection(testUri(), { serverSelectionTimeoutMS: 10000 })
    .asPromise();
  try {
    expect(db.name).toBe("mmm_test");
    await messages(email);
    await registerUser(db, { name: "Recovery Fixture", email, password });
    const unknown = await request.post(api + "forgot-password", {
      headers,
      data: { email: randomUUID() + "@example.com" },
    });
    expect(unknown.status()).toBe(202);
    expect(
      (
        await page.request.post(api + "login", {
          headers,
          data: { email, password },
        })
      ).status(),
    ).toBe(200);
    await page.goto("/forgot-password");
    await page.getByLabel("Email address").fill(email.toUpperCase());
    const expected = {
      success: true,
      data: {
        message: "If an account exists, we’ll send a password reset link.",
      },
    };
    expect(unknown.headers()["cache-control"]).toContain("no-store");
    expect(await unknown.json()).toEqual(expected);
    // Capture the real response before the browser discards the unread body.
    let knownBody: unknown;
    await page.route(
      api + "forgot-password",
      async (route) => {
        const response = await route.fetch();
        knownBody = await response.json();
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    const response = page.waitForResponse(api + "forgot-password");
    await page.getByRole("button", { name: "Send reset link" }).click();
    const known = await response;
    expect(known.status()).toBe(unknown.status());
    expect(known.headers()["cache-control"]).toContain("no-store");
    expect(knownBody).toEqual(expected);
    await expect(page.getByText(email, { exact: true })).toBeVisible();
    const limited = await request.post(api + "forgot-password", {
      headers,
      data: { email },
    });
    expect(limited.status()).toBe(429);
    expect(Number(limited.headers()["retry-after"])).toBeGreaterThan(0);
    await expect.poll(async () => (await messages(email)).length).toBe(1);
    const first = (await messages(email))[0];
    async function readLink(id: string) {
      const mail = await (await fetch(inbox + "message/" + id)).json();
      const link = mail.Text.match(
        /http:\/\/127\.0\.0\.1:3127\/reset-password#token=[\w-]{43}/,
      )?.[0];
      if (!link || !mail.HTML.includes(link)) throw Error("Missing reset link");
      return String(link);
    }
    const previous = await readLink(first.ID);
    await page
      .getByRole("button", { name: "Resend email" })
      .click({ timeout: 40000 });
    await expect.poll(async () => (await messages(email)).length).toBe(2);
    const latest = (await messages(email)).find((m) => m.ID !== first.ID)!;
    const link = await readLink(latest.ID);
    await page.goto(previous);
    await expect(page.getByText("Reset link unavailable.")).toBeVisible();
    await page.goto(link, { waitUntil: "commit" });
    await expect(
      page.getByLabel("New password", { exact: true }),
    ).toBeVisible();
    await expect(page).toHaveURL("/reset-password");
    expect((await page.request.get(api + "session")).status()).toBe(200);
    await page.getByLabel("New password", { exact: true }).fill(newPassword);
    await page
      .getByLabel("Confirm password", { exact: true })
      .fill(newPassword);
    await page.getByRole("button", { name: "Reset password" }).click();
    await expect(page.getByText("Password reset successful.")).toBeVisible();
    expect((await page.request.get(api + "session")).status()).toBe(401);
    await expect
      .poll(async () =>
        (await messages(email)).some((m) => m.Subject.includes("has changed")),
      )
      .toBe(true);
    await page.goto(link, { waitUntil: "commit" });
    await expect(page.getByText("Reset link unavailable.")).toBeVisible();
    for (const [value, status] of [
      [password, 401],
      [newPassword, 200],
    ] as const) {
      expect(
        (
          await request.post(api + "login", {
            headers,
            data: { email, password: value },
          })
        ).status(),
      ).toBe(status);
    }
  } finally {
    try {
      const user = await db
        .collection("users")
        .findOne({ normalizedEmail: email });
      if (user) {
        for (const name of ["sessions", "recovery_tokens"])
          await db.collection(name).deleteMany({ userId: user._id });
        await db
          .collection("users")
          .deleteOne({ _id: user._id, normalizedEmail: email });
      }
      await clearMail(email);
    } finally {
      await db.close();
    }
  }
});

test("expired, rolled back and concurrent resets respect single use", async () => {
  const db = await mongoose
    .createConnection(testUri(), { serverSelectionTimeoutMS: 10000 })
    .asPromise();
  const email = randomUUID() + "@example.com";
  try {
    expect(db.name).toBe("mmm_test");
    const user = await registerUser(db, {
      name: "Reset Fixture",
      email,
      password: randomUUID(),
    });
    const model = await recoveryModel(db);
    let failedToken: string | undefined;
    await expect(
      issueRecovery(db, email, async (_, token) => {
        failedToken = token;
        throw Error("Simulated delivery rejection");
      }),
    ).rejects.toThrow("Simulated delivery rejection");
    if (!failedToken) throw Error("No recovery link generated");
    await expect(checkLink(db, failedToken)).rejects.toMatchObject({
      code: "RESET_LINK_UNAVAILABLE",
    });
    const token = randomBytes(32).toString("base64url");
    const tokenDigest = createHash("sha256").update(token).digest("hex");
    await model.replaceOne(
      { userId: user.id },
      { userId: user.id, tokenDigest, expiresAt: new Date(Date.now() - 1000) },
    );
    await expect(checkLink(db, token)).rejects.toMatchObject({
      code: "RESET_LINK_UNAVAILABLE",
    });
    await expect(resetPassword(db, token, randomUUID())).rejects.toMatchObject({
      code: "RESET_LINK_UNAVAILABLE",
    });
    await model.replaceOne(
      { userId: user.id },
      { userId: user.id, tokenDigest, expiresAt: new Date(Date.now() + 60000) },
      { upsert: true },
    );
    // A failure after claiming the token must roll back the claim.
    await expect(resetPassword(db, token, "short")).rejects.toThrow();
    await checkLink(db, token);
    const outcomes = await Promise.allSettled([
      resetPassword(db, token, randomUUID()),
      resetPassword(db, token, randomUUID()),
    ]);
    expect(outcomes.filter((o) => o.status === "fulfilled")).toHaveLength(1);
    expect(outcomes.find((o) => o.status === "rejected")?.reason).toMatchObject(
      { code: "RESET_LINK_UNAVAILABLE" },
    );
  } finally {
    try {
      const user = await db
        .collection("users")
        .findOne({ normalizedEmail: email });
      if (user) {
        await db.collection("recovery_tokens").deleteMany({ userId: user._id });
        await db
          .collection("users")
          .deleteOne({ _id: user._id, normalizedEmail: email });
      }
    } finally {
      await db.close();
    }
  }
});
