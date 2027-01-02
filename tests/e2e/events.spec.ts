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
  await link("Upcoming 0").click();
  await expect(input("Status")).toHaveValue("Upcoming");
  await link("Use a template").click();
  await expect(
    page.getByRole("button", { name: /Telugu Wedding/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await button("Continue").click();
  await button("Deselect all").click();
  await input("Haldi Ceremony").check();
  await button("Add 1 draft").click();
  await expect(link("Finish scheduling")).toBeVisible();
  await input("Status").selectOption("Upcoming");
  await expect(page.getByText("No matching events.")).toBeVisible();
  await link("Use a template").click();
  await button("Continue").click();
  await expect(
    page.getByRole("checkbox", { name: /Haldi Ceremony/ }),
  ).toBeDisabled();
  await link("Back to events").click();
  await button("Clear filters").click();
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
  await fixEventTime(page, "2030-05-20T00:00:00+05:30");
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
    await expect(
      manager.getByRole("link", { name: /Open in Maps/ }),
    ).toHaveAttribute(
      "href",
      "https://www.google.com/maps/search/?api=1&query=12.97%2C77.59",
    );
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
    await page.getByLabel("Venue name").fill("Marine Drive");
    await page.getByLabel("City", { exact: true }).fill("Mumbai");
    await page.getByRole("button", { name: "Save changes" }).click();
    const maps = page.getByRole("link", { name: /Open in Maps/ });
    await expect(maps).toHaveAttribute(
      "href",
      /query=Marine%20Drive%2C%20Mumbai$/,
    );
    await page.getByRole("link", { name: "Edit event" }).click();
    await page.getByLabel("Map pin").selectOption("replace");
    await page.getByLabel("Latitude").fill("91");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(
      page.getByText("Enter a number between -90 and 90."),
    ).toBeVisible();
    await page.getByLabel("Latitude").fill("18.94");
    await page.getByLabel("Longitude").fill("72.82");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(maps).toHaveAttribute("href", /query=18.94%2C72.82$/);
    await page.getByRole("link", { name: "Edit event" }).click();
    await page.getByLabel("Map pin").selectOption("clear");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(maps).toHaveAttribute(
      "href",
      /query=Marine%20Drive%2C%20Mumbai$/,
    );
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

async function fixEventTime(page: Page, instant: string) {
  await page.clock.setFixedTime(new Date(instant));
  await page.route("**/api/v1/wedding", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: {
        ...response.headers(),
        "x-server-time": new Date(instant).toISOString(),
      },
    });
  });
}
async function eventHeaders(page: Page, baseURL: string) {
  const { data } = await (
    await page.request.get("/api/v1/auth/session")
  ).json();
  return {
    origin: baseURL,
    "x-mmm-request": "1",
    "x-csrf-token": data.csrfToken,
  };
}
async function seedSchedule(page: Page, baseURL: string) {
  const headers = await eventHeaders(page, baseURL);
  async function add(name: string, start: string, end: string) {
    const response = await page.request.post("/api/v1/events", {
      headers,
      data: {
        name,
        status: "scheduled",
        startAt: start + "+05:30",
        endAt: end + "+05:30",
      },
    });
    expect(response.status()).toBe(201);
    return (await response.json()).data;
  }
  await add("Overnight vigil", "2030-05-31T22:00:00", "2030-06-01T02:00:00");
  await add("Midnight dinner", "2030-05-31T20:00:00", "2030-06-01T00:00:00");
  await add("Late reception", "2030-05-31T21:00:00", "2030-06-01T00:00:01");
  const morning = await add(
    "Morning vows",
    "2030-05-20T08:17:00",
    "2030-05-20T10:00:00",
  );
  return { headers, morning, add };
}
async function dashboardEvent(
  page: Page,
  origin: string,
  name: string,
  hours: number,
) {
  const headers = await eventHeaders(page, origin);
  const now = Date.now();
  const at = (h: number) => new Date(now + h * 3600000).toISOString();
  const result = await page.request.post("/api/v1/events", {
    headers,
    data: {
      name,
      status: "scheduled",
      startAt: at(hours),
      endAt: at(hours + 2),
    },
  });
  expect(result.status()).toBe(201);
  const { id, version } = (await result.json()).data;
  return { headers, url: "/api/v1/events/" + id, version };
}
test("Dashboard tracks scheduled, ongoing, canceled and completed events", async ({
  wedding,
  page,
  baseURL,
}) => {
  void wedding;
  await page.goto("/dashboard");
  await expect(page.getByText("Let’s plan your celebrations")).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Use a template" }),
  ).toHaveAttribute("href", "/events/templates");
  const later = await dashboardEvent(page, baseURL!, "Evening vows", 12);
  const live = await dashboardEvent(page, baseURL!, "Welcome lunch", -1);
  const refresh = page.getByRole("button", { name: "Refresh events" });
  await refresh.click();
  await expect(page.getByRole("link", { name: "Upcoming 1" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Welcome lunch/ }),
  ).toHaveAttribute("href", live.url.replace("/api/v1", ""));
  expect(
    (
      await page.request.post(later.url + "/cancel", {
        headers: later.headers,
        data: { version: later.version },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await page.request.patch(live.url, {
        headers: live.headers,
        data: { version: live.version, status: "completed" },
      })
    ).status(),
  ).toBe(200);
  await refresh.click();
  await expect(page.getByRole("link", { name: "Completed 1" })).toBeVisible();
  await expect(
    page.getByRole("link", { name: /canceled \(1\)/i }),
  ).toBeVisible();
  await expect(page.getByText("No upcoming events scheduled.")).toBeVisible();
  await expect(page.getByText("Happening now")).toHaveCount(0);
  await page.route("**/api/v1/dashboard/summary", async (route) => {
    const response = await route.fetch();
    const json = await response.json();
    Object.assign(json.data.wedding, {
      title: "Archived celebration",
      weddingDate: "2031-06-12",
      state: "archived",
    });
    await route.fulfill({ response, json });
  });
  await refresh.click();
  await expect(
    page.getByRole("heading", { name: "Archived celebration" }),
  ).toBeVisible();
  await expect(page.getByText("12 June 2031")).toBeVisible();
  await expect(page.getByText("Archived · Read only")).toBeVisible();
  await expect(page.getByText(/days? to go/i)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Add event" })).toHaveCount(0);
});

test("Dashboard on mobile retains manager data on failure and links to filtered events", async ({
  wedding,
  page,
  browser,
  baseURL,
}) => {
  const manager = await browser.newPage({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  try {
    await wedding.manager(manager);
    // The event is still upcoming on the server but has started on the device clock.
    await manager.clock.setFixedTime(new Date(Date.now() + 5 * 60000));
    await dashboardEvent(page, baseURL!, "Garden reception", 2 / 60);
    await manager.goto("/dashboard");
    await expect(manager.getByText("Garden reception")).toBeVisible();
    await dashboardEvent(page, baseURL!, "Family lunch", 9);
    await manager.route(
      "**/api/v1/dashboard/summary",
      (route) => route.fulfill({ status: 503, json: { success: false } }),
      { times: 1 },
    );
    await manager.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(manager.getByText(/Couldn’t refresh events/)).toBeVisible();
    await expect(manager.getByText("Garden reception")).toBeVisible();
    await manager.getByRole("button", { name: "Retry" }).click();
    await expect(manager.getByText("Family lunch")).toBeVisible();
    expect(
      await manager.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await manager.getByRole("link", { name: "Upcoming 2" }).click();
    await expect(manager.getByLabel("Status", { exact: true })).toHaveValue(
      "Upcoming",
    );
    await expect(
      manager.getByText("Garden reception", { exact: true }),
    ).toBeVisible();
    await manager.getByLabel("Status", { exact: true }).selectOption("");
    await expect(manager).toHaveURL("/events");
  } finally {
    await manager.close();
  }
});
test("Schedule calendar loads one month, remembers dates and moves ceremonies across months", async ({
  wedding,
  page,
  baseURL,
}) => {
  void wedding;
  await fixEventTime(page, "2030-05-15T10:00:00+05:30");
  await page.goto("/events");
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await expect(page.getByText("No events this month.")).toBeVisible();
  await expect(page).toHaveURL(/date=2030-05-20$/);
  await seedSchedule(page, baseURL!);
  const button = (name: string | RegExp) =>
    page.getByRole("button", { name, exact: true });
  const calls: string[] = [];
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (url.pathname === "/api/v1/events/calendar") calls.push(url.search);
  });
  await page.goto("/events?view=calendar&date=2030-02-30");
  await expect(
    page.getByRole("heading", { name: "Morning vows" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/date=2030-05-20$/);
  await button(/31 May 2030, 3 events/).click();
  await expect(
    page.getByRole("heading", { name: "Overnight vigil" }),
  ).toBeVisible();
  expect(calls).toEqual(["?from=2030-05-01&to=2030-05-31"]);
  await page.goBack();
  await expect(button(/20 May 2030, 1 event/)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.goForward();
  await expect(page).toHaveURL(/date=2030-05-31$/);
  await page.reload();
  await expect(button(/31 May 2030, 3 events/)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.route(
    "**/api/v1/events/calendar?*",
    (route) => route.fulfill({ status: 503, json: { success: false } }),
    { times: 1 },
  );
  await button("Refresh events").click();
  await expect(page.getByText(/Couldn’t refresh/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Overnight vigil" }),
  ).toBeVisible();
  await button("Try again").click();
  await expect(page.getByText(/Couldn’t refresh/)).toHaveCount(0);
  await page.setViewportSize({ width: 320, height: 680 });
  await button("Next month").click();
  await expect(button(/1 Jun 2030, 2 events/)).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Overnight vigil" }),
  ).toBeVisible();
  await expect(
    page.getByRole("heading", { name: "Midnight dinner" }),
  ).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await button("Next month").click();
  await expect(page.getByText("No events this month.")).toBeVisible();
  await button("Today").click();
  await expect(page.getByText("No events on this date.")).toBeVisible();
  await button(/20 May 2030, 1 event/).click();
  await page.setViewportSize({ width: 1280, height: 840 });
  await expect(page.getByText("4 events this month")).toBeVisible();
  await button("Actions for Morning vows").click();
  await button("Reschedule").click();
  await page.getByLabel("Start date").fill("2030-06-01");
  await page.route(
    "**/api/v1/events/calendar?*",
    (route) => route.fulfill({ status: 503, json: { success: false } }),
    { times: 1 },
  );
  await button("Confirm reschedule").click();
  await expect(page.getByText(/Couldn’t refresh/)).toBeVisible();
  await expect(page.getByText("3 events this month")).toBeVisible();
  await expect(page.getByText("No events on this date.")).toBeVisible();
  await button("Try again").click();
  await expect(page.getByText(/Couldn’t refresh/)).toHaveCount(0);
  await expect(page.getByText("3 events this month")).toBeVisible();
  await button("Next month").click();
  await expect(button(/1 Jun 2030, 3 events/)).toBeVisible();
  await page.getByRole("link", { name: /Morning vows/ }).click();
  await page.getByRole("link", { name: "Back to events" }).click();
  await expect(button(/1 Jun 2030, 3 events/)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await button(/\b2 Jun 2030, 0 events/).click();
  await button(/1 Jun 2030, 3 events/).click();
  const release = Promise.withResolvers<void>();
  const committed = Promise.withResolvers<number>();
  await page.route(
    "**/api/v1/events/*/cancel",
    async (route) => {
      const response = await route.fetch();
      committed.resolve(response.status());
      await release.promise;
      await route.fulfill({ response });
    },
    { times: 1 },
  );
  const before = calls.length;
  try {
    await button("Actions for Morning vows").click();
    await button("Cancel event").click();
    await button("Cancel event").click();
    expect(await committed.promise).toBe(200);
    await page.goBack();
    await expect(page).toHaveURL(/date=2030-06-02$/);
  } finally {
    release.resolve();
  }
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("2 events this month")).toBeVisible();
  await expect(button(/1 Jun 2030, 2 events/)).toBeVisible();
  await expect.poll(() => calls.length).toBeGreaterThan(before);
  await expect(button("Refresh events")).toBeEnabled();
  await expect(button(/\b2 Jun 2030, 0 events/)).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
test("Schedule itinerary groups days, keeps completed events and refreshes after changes", async ({
  page,
  wedding,
  baseURL,
}) => {
  void wedding;
  await fixEventTime(page, "2030-05-15T10:00:00+05:30");
  const { headers, morning, add } = await seedSchedule(page, baseURL!);
  const canceled = await add(
    "Canceled gathering",
    "2030-05-21T18:00:00",
    "2030-05-21T19:00:00",
  );
  expect(
    (
      await page.request.post("/api/v1/events/" + canceled.id + "/cancel", {
        headers,
        data: { version: canceled.version },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await page.request.patch("/api/v1/events/" + morning.id, {
        headers,
        data: { version: morning.version, status: "completed" },
      })
    ).status(),
  ).toBe(200);
  expect(
    (
      await page.request.post("/api/v1/events", {
        headers,
        data: { name: "Draft brunch" },
      })
    ).status(),
  ).toBe(201);
  await page.goto("/events?view=itinerary");
  await expect(page.locator("main h2")).toHaveText([
    /Day 1 · .*20 May 2030/,
    /Day 2 · .*31 May 2030/,
  ]);
  await expect(page.locator("main h3")).toHaveText([
    "Morning vows",
    "Midnight dinner",
    "Late reception",
    "Overnight vigil",
  ]);
  await expect(page.getByText("Completed", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("article").filter({ hasText: "Overnight vigil" }),
  ).toContainText("1 Jun 2030");
  await page.getByRole("link", { name: /Overnight vigil/ }).click();
  await page.getByRole("link", { name: "Back to events" }).click();
  await expect(page).toHaveURL(/view=itinerary$/);
  await page
    .getByRole("button", { name: "Actions for Midnight dinner" })
    .click();
  await page.getByRole("button", { name: "Cancel event" }).click();
  await page.getByRole("button", { name: "Cancel event" }).click();
  await expect(page.locator("main h3")).toHaveText([
    "Morning vows",
    "Late reception",
    "Overnight vigil",
  ]);
  await page.getByRole("link", { name: "Calendar", exact: true }).click();
  await page.getByRole("button", { name: /31 May 2030, 2 events/ }).click();
  await expect(page.locator("main h3")).toHaveText([
    "Late reception",
    "Overnight vigil",
  ]);
});
