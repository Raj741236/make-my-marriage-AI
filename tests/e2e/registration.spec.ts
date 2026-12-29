import { randomUUID } from "node:crypto";
import { setTimeout as pause } from "node:timers/promises";
import { test, expect } from "@playwright/test";
import mongoose from "mongoose";
import { testUri } from "./database";
import { guardRegistration } from "./registration-requests";

for (const method of ["double click", "Enter"]) {
  test("registration through Next.js using " + method, async ({ page }) => {
    const db = await mongoose
      .createConnection(testUri(), {
        serverSelectionTimeoutMS: 10000,
        autoIndex: false,
      })
      .asPromise();
    const email = "planner-" + randomUUID() + "@example.com";
    const filter = { normalizedEmail: email };
    const users = db.collection("users");
    try {
      expect(db.name).toBe("mmm_test");
      expect(await users.countDocuments(filter)).toBe(0);
      const registration = await guardRegistration(page);
      try {
        await page.goto("/register");
        await expect(
          page.getByRole("heading", { name: "Create your account." }),
        ).toBeVisible();
        const password = randomUUID();
        await page.locator("#name").fill("  Sample Planner  ");
        await page.locator("#email").fill(email.toUpperCase());
        await page.locator("#password").fill(password);
        await page.locator("#confirm-password").fill(password);
        await page.locator("#accepted").check();
        const button = page.getByRole("button", { name: "Create account" });
        if (method === "double click") await button.dblclick();
        else await page.locator("#confirm-password").press("Enter");
        await expect(
          page.getByRole("button", { name: /Creating your account/ }),
        ).toBeDisabled();
        await expect(page.locator("#email")).toBeDisabled();
        registration.allow();
        await expect(
          page.getByRole("heading", { name: "Welcome to Make My Marriage!" }),
        ).toBeFocused();
        await expect(
          page.getByText("Your account has been created successfully."),
        ).toBeVisible();
        expect(await users.countDocuments(filter)).toBe(1);
        const saved = await users.findOne(filter, {
          projection: { name: 1, email: 1 },
        });
        expect(saved?.name).toBe("Sample Planner");
        expect(saved?.email).toBe(email);
        // Leave the confirmation visible for the person watching the demo.
        if (process.env.npm_lifecycle_event === "test:e2e:headed")
          await pause(2500);
        if (method === "double click") {
          await page.getByRole("link", { name: "Back to homepage" }).click();
          await expect(page).toHaveURL("/");
        } else {
          await page.reload();
          await expect(button).toBeEnabled();
        }
        expect(registration.requests).toEqual(["POST"]);
        expect(registration.status).toBe(201);
      } finally {
        // A failed assertion cancels the held request. Drain any already
        // forwarded POST before removing the fixture, even on UI failure.
        try {
          await registration.drain();
        } finally {
          await users.deleteMany(filter);
          expect(await users.countDocuments(filter)).toBe(0);
        }
      }
    } finally {
      await db.close();
    }
  });
}
