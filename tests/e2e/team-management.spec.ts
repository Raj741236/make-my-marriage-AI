import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { expect, test, type Page } from "@playwright/test";
import { testUri } from "./database";
import { inbox, messages, clearMail } from "./helpers/mailpit";
import { registerUser } from "../../src/modules/auth/services/credentials";
import { createWedding } from "../../src/modules/wedding/services/wedding";

test("admin manages Mailpit invitations and a mobile manager has read-only access", async ({
  page,
  browser,
  baseURL,
}) => {
  test.setTimeout(180000);
  const db = await mongoose.createConnection(testUri()).asPromise();
  const emails = Array.from({ length: 3 }, () => randomUUID() + "@example.com");
  const [owner, partner, family] = emails;
  const accounts = { normalizedEmail: { $in: emails } };
  const users = db.collection("users");
  const password = "Wedding!8" + randomUUID();
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  const dialog = page.getByRole("dialog");
  const accepted = page.getByText("Email provider accepted the invitation.");
  async function checkLayout(width: number, height: number) {
    await page.setViewportSize({ width, height });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  async function login(target: Page, email: string) {
    const response = await target.request.post("/api/v1/auth/login", {
      headers: { origin: baseURL!, "x-mmm-request": "1" },
      data: { email, password },
    });
    expect(response.status()).toBe(200);
  }
  async function send(email: string) {
    await button(
      email === partner ? "Invite partner" : "Invite family member",
    ).click();
    await dialog
      .getByLabel(/full name/i)
      .fill(email === partner ? "Sample Partner" : "Family Manager");
    await dialog.getByLabel("Email address").fill(email);
    await dialog.getByRole("button", { name: "Send invitation" }).click();
    await expect(accepted).toBeVisible();
    await expect(page.getByText(email, { exact: true }).first()).toBeVisible();
  }
  async function accept(email: string) {
    const recipient = await browser.newPage({
      baseURL,
      viewport: { width: 390, height: 844 },
    });
    try {
      await login(recipient, email);
      const [message] = await messages(email);
      const mail = await (await fetch(inbox + "message/" + message.ID)).json();
      const path = mail.Text.match(/\/invite#token=[A-Za-z0-9_-]{43}/)?.[0];
      if (!path) throw Error("Missing invitation link");
      await recipient.goto(path);
      await recipient
        .getByRole("button", { name: "Accept invitation" })
        .click();
      await expect(recipient).toHaveURL(
        email === partner ? "/dashboard" : "/pending-approval",
      );
    } finally {
      await recipient.close();
    }
    await page.bringToFront();
    await button("Refresh team").click();
  }
  async function confirm(label: string) {
    await button(label).click();
    await dialog.getByRole("button", { name: label }).click();
    await expect(dialog).toHaveCount(0);
  }
  try {
    expect(db.name).toBe("mmm_test");
    const admin = await registerUser(db, {
      name: "Sample Planner",
      email: owner,
      password,
    });
    await registerUser(db, {
      name: "Sample Partner",
      email: partner,
      password,
    });
    await registerUser(db, { name: "Family Manager", email: family, password });
    await createWedding(db, admin.id, {
      title: "Priya and Rahul",
      brideName: "Priya",
      groomName: "Rahul",
      weddingDate: "2030-05-20",
      timezone: "Asia/Kolkata",
      location: { country: "India", state: "Karnataka", city: "Bengaluru" },
      traditionCode: "telugu",
    });
    await login(page, owner);
    await page.goto("/dashboard");
    await page.getByRole("link", { name: "Team Members" }).click();
    await expect(page.getByText("Planning is better together")).toBeVisible();
    await checkLayout(1440, 900);
    await button("Invite partner").click();
    await dialog.getByRole("button", { name: "Send invitation" }).click();
    await expect(dialog.getByLabel(/full name/i)).toBeFocused();
    const name = dialog.getByLabel(/full name/i);
    const email = dialog.getByLabel("Email address");
    await name.fill("Draft Partner");
    await email.fill(partner);
    const focus = () =>
      page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.route(
      "**/api/v1/members",
      (route) => route.fulfill({ status: 503, json: {} }),
      { times: 1 },
    );
    await focus();
    await expect(dialog.getByRole("alert")).toContainText("couldn’t refresh");
    await dialog.getByRole("button", { name: "Try again" }).click();
    await expect(dialog.getByRole("alert")).toHaveCount(0);
    await expect(name).toHaveValue("Draft Partner");
    await expect(email).toHaveValue(partner);
    await page.route(
      "**/api/v1/members",
      (route) => route.fulfill({ status: 403, json: {} }),
      { times: 1 },
    );
    await focus();
    await expect(
      page.getByText("This team is no longer available to your account."),
    ).toBeVisible();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText(owner)).toHaveCount(0);
    await button("Try again").click();
    await button("Invite partner").click();
    await expect(email).toHaveValue("");
    await page.keyboard.press("Escape");
    await expect(button("Invite partner")).toBeFocused();
    await send(partner);
    await accept(partner);
    await button("Members (2)").click();
    await expect(button("Invite partner")).toHaveCount(0);
    await checkLayout(768, 1024);
    await send(family);
    await expect(button(/Resend in/)).toBeDisabled();
    await checkLayout(390, 844);
    // Age only this test account's receipt to avoid waiting a minute.
    await db
      .collection("member_invites")
      .updateOne(
        { normalizedEmail: family },
        { $set: { "delivery.queuedAt": new Date(Date.now() - 61000) } },
      );
    await page.reload();
    await button("Resend invitation").click();
    await expect(accepted).toBeVisible();
    expect(await messages(family)).toHaveLength(2);
    await confirm("Cancel invitation");
    await expect(page.getByText("No pending invitations.")).toBeVisible();
    await clearMail(family);
    await send(family);
    await accept(family);
    await button("Requests (1)").click();
    await checkLayout(768, 1024);
    await button("Reject").click();
    await dialog.getByRole("button", { name: "Reject request" }).click();
    await expect(
      page.getByText("No joining requests to review."),
    ).toBeVisible();
    await clearMail(family);
    await send(family);
    await accept(family);
    await button("Requests (1)").click();
    await checkLayout(1440, 900);
    // Commit the real approval, then delay its response until the admin leaves.
    const release = Promise.withResolvers<void>();
    const committed = Promise.withResolvers<number>();
    await page.route(
      "**/member-invites/*/approve",
      async (route) => {
        const response = await route.fetch();
        committed.resolve(response.status());
        await release.promise;
        await route.fulfill({ response });
      },
      { times: 1 },
    );
    const response = page.waitForResponse("**/member-invites/*/approve");
    try {
      await button("Approve").click();
      expect(await committed.promise).toBe(200);
      await page.getByRole("link", { name: "Dashboard" }).click();
      await expect(page).toHaveURL("/dashboard");
      await expect(
        page.getByRole("heading", { name: "Priya and Rahul" }),
      ).toBeVisible();
    } finally {
      release.resolve();
    }
    await (await response).finished();
    await page.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await expect(page).toHaveURL("/dashboard");
    await page.getByRole("link", { name: "Team Members" }).click();
    await expect(button("Members (3)")).toBeVisible();
    const manager = await browser.newPage({
      baseURL,
      viewport: { width: 320, height: 640 },
    });
    try {
      await login(manager, family);
      await manager.goto("/dashboard");
      await manager
        .getByRole("button", { name: "Open navigation menu" })
        .click();
      await manager.getByRole("link", { name: "Team Members" }).click();
      await expect(manager.getByText("3 approved collaborators")).toBeVisible();
      await expect(manager.getByText("Sample Partner")).toBeVisible();
      await expect(manager.getByText(/@example.com/)).toHaveCount(0);
      await expect(
        manager.getByRole("button", { name: /invite|remove|approve/i }),
      ).toHaveCount(0);
      expect(
        await manager.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.bringToFront();
      await page.setViewportSize({ width: 390, height: 844 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await confirm("Remove member");
      await expect(button("Members (2)")).toBeVisible();
      expect((await manager.request.get("/api/v1/members")).status()).toBe(403);
    } finally {
      await manager.close();
    }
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
