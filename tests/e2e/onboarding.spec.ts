import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";
import mongoose from "mongoose";
import { testUri } from "./database";
import { registerUser } from "../../src/modules/auth/services/credentials";

test("signed-in wedding preview retains edits on mobile and desktop", async ({
  page,
  browser,
  baseURL,
}) => {
  await page.goto("/onboarding/create");
  await expect(page).toHaveURL("/login");
  const db = await mongoose
    .createConnection(testUri(), { serverSelectionTimeoutMS: 10000 })
    .asPromise();
  const email = randomUUID() + "@example.com";
  const password = randomUUID();
  try {
    expect(db.name).toBe("mmm_test");
    await registerUser(db, { name: "Sample Planner", email, password });
    const login = await page.request.post("/api/v1/auth/login", {
      headers: { origin: baseURL!, "x-mmm-request": "1" },
      data: { email, password },
    });
    expect(login.status()).toBe(200);
    const noScript = await browser.newPage({
      baseURL,
      javaScriptEnabled: false,
      storageState: await page.context().storageState(),
    });
    try {
      await noScript.goto("/onboarding/create");
      await expect(noScript.locator("form")).toHaveAttribute("method", "post");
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
    await page.getByText("Preview my wedding").click();
    await expect(page.getByText("Choose a wedding tradition.")).toBeVisible();
    await page.locator("#date").fill("2028-05-20");
    await page.locator("#state").selectOption("Karnataka");
    await page.locator("#city").fill("Bengaluru");
    await page.getByText("Telugu", { exact: true }).click();
    await checkLayout();
    await page.getByRole("button", { name: "Back", exact: true }).click();
    await expect(page.locator("#title")).toHaveValue("Our wedding");
    await page.getByText("Continue", { exact: true }).click();
    await page.getByText("Preview my wedding").click();
    await expect(
      page.getByRole("heading", { name: "Our wedding", exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Bengaluru, Karnataka")).toBeVisible();
    await expect(page.getByText("20 May 2028")).toBeVisible();
    await checkLayout();
    await page.getByText("Edit details").click();
    await expect(page.locator("#bride")).toHaveValue("Priya Rao");
  } finally {
    try {
      const user = await db
        .collection("users")
        .findOne({ normalizedEmail: email });
      if (user) {
        await db.collection("sessions").deleteMany({ userId: user._id });
        await db
          .collection("users")
          .deleteOne({ _id: user._id, normalizedEmail: email });
      }
    } finally {
      await db.close();
    }
  }
});
