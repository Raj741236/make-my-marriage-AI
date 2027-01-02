import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { test, expect } from "@playwright/test";
import { testUri } from "./database";
import { registerUser } from "../../src/modules/auth/services/credentials";
import { createWedding } from "../../src/modules/wedding/services/wedding";

test("Events preview shares drafts and schedules across views and resets on reload", async ({
  page,
  baseURL,
}) => {
  test.setTimeout(150000);
  page.setDefaultTimeout(16000);
  const db = await mongoose.createConnection(testUri()).asPromise();
  const email = randomUUID() + "@example.com",
    password = "Wedding!8" + randomUUID();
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
  try {
    expect(db.name).toBe("mmm_test");
    const user = await registerUser(db, {
      name: "Sample Planner",
      email,
      password,
    });
    await createWedding(db, user.id, {
      title: "Priya and Rahul",
      brideName: "Priya",
      groomName: "Rahul",
      weddingDate: "2030-05-20",
      timezone: "Asia/Kolkata",
      location: { country: "India", state: "Karnataka", city: "Bengaluru" },
      traditionCode: "telugu",
    });
    expect(
      (
        await page.request.post("/api/v1/auth/login", {
          headers: { origin: baseURL!, "x-mmm-request": "1" },
          data: { email, password },
        })
      ).status(),
    ).toBe(200);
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
    await page.evaluate(() => {
      const read = FileReader.prototype.readAsDataURL;
      FileReader.prototype.readAsDataURL = function (file) {
        if (file instanceof File && file.name === "slow.png") {
          document.addEventListener(
            "finish-old-read",
            () => {
              Object.defineProperty(this, "result", {
                value: "data:image/png;base64,dGVzdA==",
              });
              this.dispatchEvent(new ProgressEvent("loadend"));
            },
            { once: true },
          );
          return;
        }
        if (file instanceof File && file.name === "failed.png") {
          this.dispatchEvent(new ProgressEvent("loadend"));
          return;
        }
        read.call(this, file);
      };
    });
    const upload = page.locator('input[type="file"]');
    const image = { mimeType: "image/png", buffer: Buffer.from("test") };
    await upload.setInputFiles({ ...image, name: "slow.png" });
    await expect(button("Save draft")).toBeDisabled();
    await expect(button("Schedule event")).toBeDisabled();
    await upload.setInputFiles({ ...image, name: "failed.png" });
    await expect(page.getByText(/Couldn’t read this image/)).toBeVisible();
    await upload.setInputFiles("public/images/landing/haldi.jpg");
    await expect(page.getByAltText("Event banner preview")).toBeVisible();
    await page.evaluate(() =>
      document.dispatchEvent(new Event("finish-old-read")),
    );
    await button("Save draft").click();
    await expect(
      page.getByRole("heading", { name: "Welcome dinner" }),
    ).toBeVisible();
    await expect(page.locator("article img")).toHaveAttribute(
      "src",
      /^data:image\/jpeg/,
    );
    await page.reload();
    await expect(
      page.getByText("Event unavailable in this preview"),
    ).toBeVisible();
  } finally {
    try {
      const users = db.collection("users");
      const accounts = { normalizedEmail: email };
      const ids = await users.distinct("_id", accounts);
      const owned = { createdByUserId: { $in: ids } };
      const weddingId = {
        $in: await db.collection("weddings").distinct("_id", owned),
      };
      for (const name of ["memberships", "website_settings"])
        await db.collection(name).deleteMany({ weddingId });
      await db.collection("weddings").deleteMany(owned);
      await db.collection("sessions").deleteMany({ userId: { $in: ids } });
      await users.deleteMany(accounts);
    } finally {
      await db.close();
    }
  }
});
