import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { test as base, expect, type Page } from "@playwright/test";
import { testUri } from "./database";
import { registerUser } from "../../src/modules/auth/services/credentials";
import { createWedding } from "../../src/modules/wedding/services/wedding";

import { templateModel } from "../../src/modules/events/services/ceremony-templates";
import { ceremonyTemplates } from "../../src/modules/events/data/ceremony-templates";

const test = base.extend<{
  wedding: { manager: (page: Page) => Promise<void> };
}>({
  wedding: async ({ page, baseURL }, runJourney) => {
    const db = await mongoose.createConnection(testUri()).asPromise();
    const emails = [
      randomUUID() + "@example.com",
      randomUUID() + "@example.com",
    ];
    const password = "Wedding!8" + randomUUID();
    const sampleId = new mongoose.Types.ObjectId();
    async function login(target: Page, email: string) {
      expect(
        (
          await target.request.post("/api/v1/auth/login", {
            headers: { origin: baseURL!, "x-mmm-request": "1" },
            data: { email, password },
          })
        ).status(),
      ).toBe(200);
    }
    try {
      expect(db.name).toBe("mmm_test");
      const Template = await templateModel(db);
      if (!(await Template.exists({ traditionCode: "telugu" })))
        await Template.create({ ...ceremonyTemplates[0], _id: sampleId });
      const user = await registerUser(db, {
        name: "Sample Planner",
        email: emails[0],
        password,
      });
      const wedding = await createWedding(db, user.id, {
        title: "Priya and Rahul",
        brideName: "Priya",
        groomName: "Rahul",
        weddingDate: "2030-05-20",
        timezone: "Asia/Kolkata",
        location: { country: "India", state: "Karnataka", city: "Bengaluru" },
        traditionCode: "telugu",
      });
      await login(page, emails[0]);
      await runJourney({
        manager: async (target) => {
          const account = await registerUser(db, {
            name: "Family Planner",
            email: emails[1],
            password,
          });
          await db.collection("memberships").insertOne({
            userId: new mongoose.Types.ObjectId(account.id),
            weddingId: new mongoose.Types.ObjectId(wedding.id),
            role: "manager",
            joinedAt: new Date(),
          });
          await login(target, emails[1]);
        },
      });
    } finally {
      try {
        const accounts = { normalizedEmail: { $in: emails } };
        const ids = await db.collection("users").distinct("_id", accounts);
        const owned = { createdByUserId: { $in: ids } };
        const weddingId = {
          $in: await db.collection("weddings").distinct("_id", owned),
        };
        for (const name of ["events", "memberships", "website_settings"])
          await db.collection(name).deleteMany({ weddingId });
        await db.collection("weddings").deleteMany(owned);
        await db.collection("sessions").deleteMany({ userId: { $in: ids } });
        await db.collection("users").deleteMany(accounts);
        await db.collection("ceremony_templates").deleteOne({ _id: sampleId });
      } finally {
        await db.close();
      }
    }
  },
});
test.describe.configure({ timeout: 150000 });
test("Templates, event actions, midnight and saved custom draft across reloads", async ({
  page,
  wedding,
}) => {
  void wedding;
  page.setDefaultTimeout(20000);
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const link = (name: string) => page.getByRole("link", { name, exact: true });
  const input = (name: string) => page.getByLabel(name, { exact: true });
  async function layout(width: number) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  await page.goto("/dashboard");
  await link("Events").click();
  await link("Use a template").click();
  await expect(
    page.getByRole("button", { name: /Telugu Wedding/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await button("Continue").click();
  await button("Deselect all").click();
  await input("Haldi Ceremony").check();
  await button("Add 1 draft").click();
  await expect(link("Finish scheduling")).toBeVisible();
  await page.reload();
  await link("Finish scheduling").click();
  await button("Schedule event").click();
  await expect(page.getByText("Required to schedule.").first()).toBeVisible();
  // Chrome emits intermediate year values during keyboard entry.
  await input("Start date").fill("0002-05-19");
  await input("Start date").fill("2030-05-19");
  await expect(input("End date")).toHaveValue("2030-05-19");
  await input("Start time").fill("08:17");
  await input("End time").fill("07:00");
  await button("Schedule event").click();
  await expect(page.getByText("End must be after the start.")).toBeVisible();
  await input("End time").fill("10:00");
  await button("Schedule event").click();
  await expect(page.getByText(/8:17 AM/)).toBeVisible();
  await link("Back to events").click();
  await link("Itinerary").click();
  await expect(page.getByText(/Day 1 ·/)).toBeVisible();
  await layout(768);
  await link("Calendar").click();
  await expect(
    page.getByRole("heading", { name: "May 2030", exact: true }),
  ).toBeVisible();
  await layout(320);
  await button("Actions for Haldi Ceremony").click();
  await button("Reschedule").click();
  await input("Start time").fill("09:00");
  await input("End date").fill("2030-05-20");
  await input("Start date").fill("2030-05-18");
  await expect(input("End date")).toHaveValue("2030-05-20");
  await input("Start date").fill("2030-05-19");
  await input("End time").fill("00:00");
  await button("Confirm reschedule").click();
  await expect(page.getByText(/9:00 AM/)).toBeVisible();
  await expect(
    page.getByRole("button", { name: /20 May 2030, 0 events/ }),
  ).toBeVisible();
  await page.clock.setFixedTime(new Date("2030-05-20T00:00:00+05:30"));
  await link("List").click();
  await input("Dates").selectOption("Today");
  await expect(page.getByText("No matching events.")).toBeVisible();
  await input("Dates").selectOption("Past");
  await page.getByRole("link", { name: /Haldi Ceremony/ }).click();
  await button("Cancel event").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Cancel event" })
    .click();
  await expect(page.getByText("Canceled", { exact: true })).toBeVisible();
  await button("Delete event").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Delete event" })
    .click();
  await link("Add event").click();
  await layout(320);
  await input("Event name").fill("Welcome dinner");

  await input("Venue name").fill("Garden Pavilion");
  await input("City").fill("Bengaluru");
  await button("Save draft").click();
  await expect(
    page.getByRole("heading", { name: "Welcome dinner" }),
  ).toBeVisible();
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Welcome dinner" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Open in Maps/ }),
  ).toHaveAttribute("href", /Garden%20Pavilion%2C%20Bengaluru/);
  await link("Back to events").click();
  await input("Search events").fill("missing");
  await expect(page.getByText("No matching events.")).toBeVisible();
  await button("Clear filters").click();
  await expect(
    page.getByRole("link", { name: /Welcome dinner/ }),
  ).toBeVisible();
  await link("Add event").click();
  await input("Event name").fill("Recovered dinner");
  await page.route(
    "**/api/v1/events",
    async (route) => {
      const response = await route.fetch();
      expect(response.status()).toBe(201);
      await route.abort();
    },
    { times: 1 },
  );
  await button("Save draft").click();
  await expect(
    page.getByText(/An event with this name is already saved/),
  ).toBeVisible();
  await expect(button("Save draft")).toBeDisabled();
  await link("Back to events").click();
  await expect(
    page.getByRole("link", { name: /Recovered dinner/ }),
  ).toHaveCount(1);
});
test("Manager edits refresh across sessions and preserve conflicting drafts", async ({
  page,
  browser,
  wedding,
  baseURL,
}) => {
  const manager = await browser.newPage({
    baseURL,
    timezoneId: "America/New_York",
  });
  try {
    await wedding.manager(manager);
    await page.goto("/events/new");
    await page.getByLabel("Event name").fill("Family dinner");
    await page.getByLabel("Start date").fill("2030-05-19");
    await page.getByLabel("Start time").fill("19:17");
    await page.getByLabel("End time").fill("21:00");
    // Seed precision and coordinates that the minute-based editor cannot enter.
    const precise = {
      startAt: "2030-05-19T13:47:45.123Z",
      endAt: "2030-05-19T15:30:15.456Z",
      rsvpDeadlineAt: "2030-05-18T13:00:37.789Z",
      venue: { mapCoordinates: { latitude: 12.97, longitude: 77.59 } },
    };
    await page.route(
      "**/api/v1/events",
      (route) =>
        route.continue({
          postData: JSON.stringify({
            ...route.request().postDataJSON(),
            ...precise,
          }),
        }),
      { times: 1 },
    );
    await page.getByRole("button", { name: "Schedule event" }).click();
    await expect(
      page.getByRole("heading", { name: "Family dinner" }),
    ).toBeVisible();
    const url = page.url();
    await page.getByRole("link", { name: "Edit event" }).click();
    await page.getByLabel("Event name").fill("My unsaved dinner");
    await page.route(
      "**/api/v1/events/*",
      (route) => route.fulfill({ status: 503, json: { success: false } }),
      { times: 1 },
    );
    await page.getByRole("button", { name: "Refresh events" }).click();
    await expect(page.getByText(/Couldn’t refresh/)).toBeVisible();
    await expect(page.getByLabel("Event name")).toHaveValue(
      "My unsaved dinner",
    );
    await manager.bringToFront();
    await manager.goto(url);
    await expect(manager.getByText(/7:17 PM/)).toBeVisible();
    await manager.getByRole("link", { name: "Edit event" }).click();
    await manager.getByLabel("Event name").fill("Manager dinner");
    const rename = manager.waitForResponse(
      (response) =>
        response.request().method() === "PATCH" &&
        response.url().includes("/api/v1/events/"),
    );
    await manager.getByRole("button", { name: "Save changes" }).click();
    const renamed = await rename;
    expect(renamed.request().postDataJSON()).toEqual({
      name: "Manager dinner",
      version: 0,
    });
    expect((await renamed.json()).data).toMatchObject(precise);
    await expect(
      manager.getByRole("heading", { name: "Manager dinner" }),
    ).toBeVisible();
    await page.bringToFront();
    await page.getByRole("button", { name: "Refresh events" }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(
      page.getByRole("button", { name: "Discard edits and reload" }),
    ).toBeVisible();
    await expect(page.getByLabel("Event name")).toHaveValue(
      "My unsaved dinner",
    );
    await page
      .getByRole("button", { name: "Discard edits and reload" })
      .click();
    await expect(page.getByLabel("Event name")).toHaveValue("Manager dinner");
    await page.goto(url);
    await page.getByRole("button", { name: "Reschedule" }).click();
    await page.getByLabel("Start time").fill("19:45");
    await page.getByRole("button", { name: "Confirm reschedule" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByText(/7:45 PM/)).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Refresh events" }),
    ).toBeEnabled();
    await expect(page).toHaveURL(url);
    await page.getByRole("button", { name: "Mark as completed" }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Mark as completed" })
      .click();
    await expect(page.getByText("Completed", { exact: true })).toBeVisible();
    await manager.bringToFront();
    await manager.getByRole("button", { name: "Refresh events" }).click();
    await expect(manager.getByText("Completed", { exact: true })).toBeVisible();
  } finally {
    await manager.close();
  }
});
