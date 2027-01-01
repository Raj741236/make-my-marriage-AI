import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { expect, test } from "@playwright/test";
import { testUri } from "./database";
import { inbox, messages, clearMail } from "./helpers/mailpit";
import { registerUser } from "../../src/modules/auth/services/credentials";
import { createWedding } from "../../src/modules/wedding/services/wedding";

test("Mailpit invitations resume after authentication and respect approval", async ({
  page,
  request,
  baseURL,
}) => {
  test.setTimeout(160000);
  const db = await mongoose.createConnection(testUri()).asPromise();
  const emails = Array.from({ length: 3 }, () => randomUUID() + "@example.com");
  const [owner, partner, family] = emails;
  const password = "Invite!7" + randomUUID();
  const users = db.collection("users");
  const accounts = { normalizedEmail: { $in: emails } };
  const headers = { origin: baseURL!, "x-mmm-request": "1" };
  const claim = "/api/v1/member-invites/claim";
  try {
    expect(db.name).toBe("mmm_test");
    const admin = await registerUser(db, {
      name: "Sample Planner",
      email: owner,
      password,
    });
    await registerUser(db, { name: "Family Manager", email: family, password });
    const fields = {
      title: "Priya and Rahul",
      brideName: "Priya",
      groomName: "Rahul",
      weddingDate: "2030-05-20",
      timezone: "Asia/Kolkata",
      location: { country: "India", state: "Karnataka", city: "Bengaluru" },
      traditionCode: "telugu",
    } as const;
    await createWedding(db, admin.id, fields);
    const login = await request.post("/api/v1/auth/login", {
      headers,
      data: { email: owner, password },
    });
    expect(login.status()).toBe(200);
    const csrf = (await login.json()).data.csrfToken;
    async function invite(email: string) {
      const res = await request.post(
        email === partner
          ? "/api/v1/wedding/partner-invite"
          : "/api/v1/member-invites",
        {
          headers: { ...headers, "x-csrf-token": csrf },
          data: { email, inviteeName: "Sample Invitee" },
        },
      );
      expect(res.status()).toBe(202);
      const data = (await res.json()).data;
      await expect
        .poll(
          async () =>
            (
              await (
                await request.get("/api/v1/operations/" + data.operationId)
              ).json()
            ).data.status,
        )
        .toBe("succeeded");
      const [message] = await messages(email);
      const mail = await (await fetch(inbox + "message/" + message.ID)).json();
      const path = mail.Text.match(/\/invite#token=[A-Za-z0-9_-]{43}/)?.[0];
      if (!path) throw Error("Missing invitation link");
      return { path, id: data.id, tokenVersion: data.tokenVersion };
    }
    async function signIn(email: string) {
      await page.locator("#email").fill(email);
      await page.locator("#password").fill(password);
      await page.getByRole("button", { name: "Log in" }).click();
      await expect(
        page.getByRole("button", { name: "Accept invitation" }),
      ).toBeVisible();
      await expect(page).toHaveURL("/invite");
    }
    const first = await invite(partner);
    // Simulate opening the email just before the provider receipt is recorded.
    const invites = db.collection("member_invites");
    const filter = { _id: new mongoose.Types.ObjectId(first.id) };
    await invites.updateOne(filter, { $set: { "delivery.status": "running" } });
    const checking = page.waitForResponse("**/member-invites/preview");
    await page.goto(first.path);
    const temporary = await checking;
    expect(temporary.status()).toBe(503);
    expect(temporary.headers()["retry-after"]).toBe("3");
    await expect(
      page.getByRole("alert").filter({ hasText: "confirming delivery" }),
    ).toBeVisible();
    await expect(page).toHaveURL("/invite");
    await invites.updateOne(filter, {
      $set: { "delivery.status": "succeeded" },
    });
    await page.getByRole("button", { name: "Check invitation" }).click();
    await expect(page.getByText("Priya and Rahul")).toBeVisible();
    await expect(page).toHaveURL("/invite");
    await page.reload();
    await page.getByRole("link", { name: "Create an account" }).click();
    await page.locator("#name").fill("Sample Partner");
    await page.locator("#email").fill(partner);
    await page.locator("#password").fill(password);
    await page.locator("#confirm-password").fill(password);
    await page.locator("#accepted").check();
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByRole("link", { name: "Continue to login" }).click();
    await signIn(partner);
    expect(
      (
        await page.request.post(claim, {
          headers,
          data: { token: first.path.split("=")[1] },
        })
      ).status(),
    ).toBe(403);
    await page.route(
      "**" + claim,
      async (route) => {
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        await route.abort();
      },
      { times: 1 },
    );
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await page.getByRole("button", { name: "Check invitation" }).click();
    await expect(page).toHaveURL("/dashboard");
    await page.goto(first.path);
    await expect(page).toHaveURL("/dashboard");
    expect(
      await db.collection("memberships").countDocuments({
        userId: (await users.findOne({ email: partner }))!._id,
        role: "admin",
        adminSlot: 2,
      }),
    ).toBe(1);
    const second = await invite(family);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(second.path);
    await page.getByRole("button", { name: "Switch account" }).click();
    await signIn(family);
    await page.getByRole("button", { name: "Accept invitation" }).click();
    await expect(
      page.getByRole("heading", { name: "Waiting for approval" }),
    ).toBeVisible();
    await page.goto("/onboarding/create");
    await expect(page).toHaveURL("/pending-approval");
    expect((await page.request.get("/api/v1/wedding")).status()).toBe(404);
    const session = (
      await (await page.request.get("/api/v1/auth/session")).json()
    ).data;
    expect(
      (
        await page.request.post("/api/v1/wedding", {
          headers: { ...headers, "x-csrf-token": session.csrfToken },
          data: fields,
        })
      ).status(),
    ).toBe(409);
    const adminHeaders = { ...headers, "x-csrf-token": csrf };
    const approval = await request.post(
      "/api/v1/member-invites/" + second.id + "/approve",
      {
        headers: adminHeaders,
        data: { tokenVersion: second.tokenVersion },
      },
    );
    expect(approval.status()).toBe(200);
    await page.getByRole("button", { name: "Check status" }).click();
    await page.getByRole("link", { name: "Go to dashboard" }).click();
    await expect(page).toHaveURL("/dashboard");
    expect(
      (await (await page.request.get("/api/v1/wedding")).json()).data.role,
    ).toBe("manager");
    const title = page.getByRole("heading", { name: fields.title });
    await expect(title).toBeVisible();
    const roster = (await (await request.get("/api/v1/members")).json()).data
      .members;
    const manager = roster.find(
      (member: { email: string }) => member.email === family,
    );
    const removal = await request.delete("/api/v1/members/" + manager.id, {
      headers: adminHeaders,
    });
    expect(removal.status()).toBe(204);
    // Playwright keeps background pages focused. Trigger only the focus event,
    // leaving session validation and navigation to the application.
    const recheck = page.waitForResponse("**/api/v1/auth/session", {
      timeout: 15000,
    });
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    expect((await recheck).status()).toBe(200);
    await expect(page).toHaveURL("/onboarding");
    await expect(title).toHaveCount(0);
    const afterRemoval = (
      await (await page.request.get("/api/v1/auth/session")).json()
    ).data;
    expect(afterRemoval.csrfToken === session.csrfToken).toBe(true);
    expect(afterRemoval.membership).toBeNull();
  } finally {
    try {
      const ids = await users.distinct("_id", accounts);
      const owned = { createdByUserId: { $in: ids } };
      const weddingId = {
        $in: await db.collection("weddings").distinct("_id", owned),
      };
      for (const name of ["member_invites", "memberships", "website_settings"])
        await db.collection(name).deleteMany({ weddingId });
      await db.collection("weddings").deleteMany(owned);
      await db.collection("sessions").deleteMany({ userId: { $in: ids } });
      await users.deleteMany(accounts);
      await Promise.all([partner, family].map(clearMail));
    } finally {
      await db.close();
    }
  }
});
