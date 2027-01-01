import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { testUri } from "./database";
import { registerUser } from "../../src/modules/auth/services/credentials";

for (const lost of [false, true])
  test(
    lost
      ? "wedding creation recovers a lost 201 without resubmitting"
      : "wedding creation persists across refresh, duplicate tabs and returning login",
    async ({ page, browser, baseURL }) => {
      test.setTimeout(100000);
      await page.goto("/onboarding/create");
      await expect(page).toHaveURL("/login");
      const db = await mongoose
        .createConnection(testUri(), { serverSelectionTimeoutMS: 10000 })
        .asPromise();
      const email = randomUUID() + "@example.com";
      const password = randomUUID();
      try {
        expect(db.name).toBe("mmm_test");
        const fixture = await registerUser(db, {
          name: "Sample Planner",
          email,
          password,
        });
        async function login() {
          await page.goto("/login");
          await page.locator("#email").fill(email);
          await page.locator("#password").fill(password);
          await page.getByRole("button", { name: "Log in" }).click();
        }
        await login();
        await expect(page).toHaveURL("/onboarding");
        await page.goto("/dashboard");
        await expect(page).toHaveURL("/onboarding");
        const endpoint = "**/api/v1/wedding";
        async function fillWedding(tab: typeof page) {
          await tab.goto("/onboarding/create");
          await tab.locator("#bride").fill("Priya");
          await tab.locator("#groom").fill("Ramesh");
          await tab.getByText("Continue", { exact: true }).click();
          await tab.locator("#date").fill("2028-05-20");
          await tab.locator("#state").selectOption("Karnataka");
          await tab.locator("#city").fill("Bengaluru");
          await tab.getByText("Telugu", { exact: true }).click();
        }
        if (lost) {
          await fillWedding(page);
          const statuses: number[] = [];
          await page.route(endpoint, async (route) => {
            if (route.request().method() !== "POST") return route.continue();
            const response = await route.fetch();
            statuses.push(response.status());
            await route.abort();
          });
          await page.getByRole("button", { name: "Create my wedding" }).click();
          await expect(page).toHaveURL("/dashboard");
          await expect(
            page.getByRole("heading", { name: "Ramesh Weds Priya" }),
          ).toBeVisible();
          expect(statuses).toEqual([201]);
          await expect(
            page.getByRole("heading", {
              name: "Welcome to your wedding dashboard, Sample Planner!",
            }),
          ).toBeVisible();
          await page.reload();
          await expect(
            page.getByRole("heading", {
              name: "Welcome back, Sample Planner!",
            }),
          ).toBeVisible();
          return;
        }
        const noScript = await browser.newPage({
          baseURL,
          javaScriptEnabled: false,
          storageState: await page.context().storageState(),
        });
        try {
          await noScript.goto("/onboarding/create");
          await expect(noScript.locator("form")).toHaveAttribute(
            "method",
            "post",
          );
          for (const selector of [
            "#bride",
            "#groom",
            "#title",
            "button[type=submit]",
          ]) {
            await expect(noScript.locator(selector)).toBeDisabled();
          }
        } finally {
          await noScript.close();
        }
        await page.goto("/");
        await page.getByRole("link", { name: "Plan your wedding" }).click();
        async function checkLayout() {
          for (const width of [1440, 360]) {
            await page.setViewportSize({ width, height: 800 });
            expect(
              await page.evaluate(() => document.documentElement.scrollWidth),
            ).toBeLessThanOrEqual(width);
          }
        }
        await page.getByRole("button", { name: "How to join" }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await page.keyboard.press("Escape");
        await checkLayout();
        await page.getByText("Create my wedding").click();
        await page.getByText("Continue", { exact: true }).click();
        await expect(page.locator("#bride")).toBeFocused();
        const nameErrors = page.getByText("Enter a name.", { exact: true });
        await expect(nameErrors).toHaveCount(2);
        await page.locator("#bride").fill("Priya");
        await expect(nameErrors).toHaveCount(1);
        await page.locator("#groom").fill("Ramesh");
        await expect(nameErrors).toHaveCount(0);
        await expect(page.getByText("Enter a wedding title.")).toHaveCount(0);
        await expect(page.locator("#title")).toHaveValue("Ramesh Weds Priya");
        await page.locator("#title").fill("Our wedding");
        await page.locator("#bride").fill("Priya Rao");
        await expect(page.locator("#title")).toHaveValue("Our wedding");
        await checkLayout();
        await page.getByText("Continue", { exact: true }).click();
        await page.getByText("Create my wedding").click();
        await expect(
          page.getByText("Choose a wedding tradition."),
        ).toBeVisible();
        await page.locator("#date").fill("2028-05-20");
        await page.locator("#state").selectOption("Karnataka");
        await page.locator("#city").fill("Bengaluru");
        await page.getByText("Telugu", { exact: true }).click();
        await checkLayout();
        await page.getByRole("button", { name: "Back", exact: true }).click();
        await expect(page.locator("#title")).toHaveValue("Our wedding");
        await page.getByText("Continue", { exact: true }).click();
        const submit = page.getByRole("button", { name: "Create my wedding" });
        await page.route(
          endpoint,
          (route) =>
            route.fulfill({
              status: 422,
              json: {
                error: {
                  details: [
                    { field: "title", message: "Please adjust your title." },
                  ],
                },
              },
            }),
          { times: 1 },
        );
        await submit.click();
        await expect(page.getByText("Please adjust your title.")).toBeVisible();
        await page.locator("#title").fill("Our wedding day");
        await expect(page.getByText("Please adjust your title.")).toHaveCount(
          0,
        );
        await page.locator("#title").fill("Our wedding");
        await page.getByText("Continue", { exact: true }).click();
        await page.route(endpoint, (route) => route.fulfill({ status: 503 }), {
          times: 1,
        });
        await submit.click();
        await expect(page.locator("form").getByRole("alert")).toContainText(
          "temporarily unavailable",
        );
        await expect(page.locator("#city")).toHaveValue("Bengaluru");

        // Keep a real second form open with the same session before the first write.
        const second = await page.context().newPage();
        await fillWedding(second);

        const created = page.waitForResponse(
          (r) =>
            r.request().method() === "POST" &&
            r.url().endsWith("/api/v1/wedding"),
        );
        await submit.dblclick();
        expect((await created).status()).toBe(201);
        await expect(page).toHaveURL("/onboarding/success");
        const title = page.getByRole("heading", {
          name: "Our wedding",
          exact: true,
        });
        await expect(title).toBeVisible();
        await page.reload();
        await expect(title).toBeVisible();
        await expect(page.getByText("Bengaluru, Karnataka")).toBeVisible();
        await expect(page.getByText("20 May 2028")).toBeVisible();
        await checkLayout();
        await page.clock.setFixedTime(new Date("2028-05-18T06:00:00Z"));
        await page.getByText("Go to dashboard").click();
        await expect(page).toHaveURL("/dashboard");
        await expect(title).toBeVisible();
        await expect(
          page.getByRole("heading", {
            name: "Welcome to your wedding dashboard, Sample Planner!",
          }),
        ).toBeVisible();
        await expect(
          page.locator("p").filter({ hasText: "Days to go" }),
        ).toHaveText("2 Days to go");
        await expect(page.getByText("Bengaluru, Karnataka")).toBeVisible();
        await expect(page.getByText("20 May 2028")).toBeVisible();
        await expect(page.getByText("Telugu", { exact: true })).toBeVisible();
        const photo = page.locator("main img");
        await expect
          .poll(() => photo.evaluate((el: HTMLImageElement) => el.naturalWidth))
          .toBeGreaterThan(0);
        for (const width of [320, 390, 768, 1440]) {
          await page.setViewportSize({ width, height: 840 });
          expect(
            await page.evaluate(() => document.documentElement.scrollWidth),
          ).toBeLessThanOrEqual(width);
          const imageBox = await photo.boundingBox();
          const heading = await title.boundingBox();
          if (width >= 1024)
            expect(heading!.x).toBeGreaterThan(
              imageBox!.x + imageBox!.width - 1,
            );
          else
            expect(heading!.y).toBeGreaterThan(
              imageBox!.y + imageBox!.height - 1,
            );
        }
        await page.reload();
        await expect(
          page.getByRole("heading", { name: "Welcome back, Sample Planner!" }),
        ).toBeVisible();

        await page.goto("/onboarding/success");
        await page.getByText("Go to dashboard").click();
        await expect(
          page.getByRole("heading", { name: "Welcome back, Sample Planner!" }),
        ).toBeVisible();
        for (const [date, message] of [
          ["2028-05-19", "1 Day to go"],
          ["2028-05-20", "It’s your wedding day!"],
          ["2028-05-21", "Wedding date has passed"],
        ]) {
          await page.clock.setFixedTime(new Date(date + "T06:00:00Z"));
          await page.evaluate(() => window.dispatchEvent(new Event("focus")));
          await expect(
            page.locator("main p").filter({ hasText: message }),
          ).toHaveText(message);
        }

        const duplicate = second.waitForResponse(
          (r) =>
            r.request().method() === "POST" &&
            r.url().endsWith("/api/v1/wedding"),
        );
        await second.getByRole("button", { name: "Create my wedding" }).click();
        expect((await duplicate).status()).toBe(409);
        await expect(second).toHaveURL("/dashboard");
        await expect(
          second.getByText("Our wedding", { exact: true }),
        ).toBeVisible();
        await second.close();

        // Hold the dashboard read until logout has revoked its session.
        const revoked = Promise.withResolvers<void>();
        const readStarted = Promise.withResolvers<void>();
        const readFinished = Promise.withResolvers<number>();
        await page.route(endpoint, async (route) => {
          readStarted.resolve();
          await revoked.promise;
          const response = await route.fetch();
          await route.fulfill({ response });
          readFinished.resolve(response.status());
        });
        await page.route(
          "**/api/v1/auth/logout",
          async (route) => {
            const response = await route.fetch();
            revoked.resolve();
            await readFinished.promise;
            await route.fulfill({ response });
          },
          { times: 1 },
        );
        await page.goto("/onboarding/create");
        await expect(page).toHaveURL("/dashboard");
        await readStarted.promise;
        await expect(page.getByText("Loading your wedding…")).toBeVisible();
        await page.getByRole("button", { name: "Log out" }).click();
        expect(await readFinished.promise).toBe(401);
        await expect(page).toHaveURL("/");
        await page.unroute(endpoint);
        await login();
        await expect(page).toHaveURL("/dashboard");
        await expect(title).toBeVisible();
        await expect(
          page.getByRole("heading", { name: "Welcome back, Sample Planner!" }),
        ).toBeVisible();
        const { data } = await (
          await page.request.get("/api/v1/auth/session")
        ).json();
        expect(data.membership.role).toBe("admin");
        const id = new mongoose.Types.ObjectId(data.membership.weddingId);
        const owner = new mongoose.Types.ObjectId(fixture.id);
        const record = await db
          .collection("weddings")
          .findOne({ _id: id, createdByUserId: owner });
        expect(record?.title).toBe("Our wedding");
        expect(
          await db
            .collection("weddings")
            .countDocuments({ createdByUserId: owner }),
        ).toBe(1);
        await db
          .collection("weddings")
          .updateOne(
            { _id: id, createdByUserId: owner },
            { $set: { "lifecycle.state": "pending_deletion" } },
          );
        await page.goto("/onboarding");
        await expect(page).toHaveURL("/dashboard");
        await expect(page.getByText("Wedding unavailable")).toBeVisible();
        await expect(title).toHaveCount(0);
      } finally {
        try {
          const user = await db
            .collection("users")
            .findOne({ normalizedEmail: email });
          if (user) {
            const ids = await db
              .collection("weddings")
              .distinct("_id", { createdByUserId: user._id });
            await db
              .collection("website_settings")
              .deleteMany({ weddingId: { $in: ids } });
            await db.collection("memberships").deleteMany({ userId: user._id });
            await db
              .collection("weddings")
              .deleteMany({ createdByUserId: user._id });
            await db.collection("sessions").deleteMany({ userId: user._id });
            await db
              .collection("users")
              .deleteOne({ _id: user._id, normalizedEmail: email });
          }
        } finally {
          await db.close();
        }
      }
    },
  );
