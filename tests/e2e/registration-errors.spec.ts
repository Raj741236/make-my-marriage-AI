import { test, expect } from "@playwright/test";
import {
  fillTimedRegistration,
  submitButton,
  successHeading,
  expectRetained,
} from "./helpers/registration-form";

const email = "planner@example.com";
const password = "fictional-test-password";
const uncertain = "We couldn’t confirm registration.";
const api = "**/api/v1/auth/register";

for (const [code, message] of [
  [
    403,
    "Registration is unavailable from this address. Please use the configured application URL.",
  ],
  [413, "Your registration details are too long. Please shorten them."],
  [500, "Something went wrong. Please try again later."],
  [503, "Registration is temporarily unavailable. Please try again later."],
  [429, "Too many registration attempts. Try again at"],
  ["offline", uncertain],
  ["malformed 201", uncertain],
  ["mismatched 201", uncertain],
  ["timeout", uncertain],
] as const) {
  test(
    "recovers from " + code + " without an automatic retry",
    async ({ page }) => {
      let calls = 0;
      const release = Promise.withResolvers<void>();
      await page.route(api, async (route) => {
        calls++;
        if (calls === 2)
          return route.fulfill({
            status: 201,
            json: {
              success: true,
              data: { name: "Sample Planner", id: "sample", email },
            },
          });
        if (calls > 2 || code === "offline")
          return route.abort("internetdisconnected");
        if (code === "malformed 201")
          return route.fulfill({
            status: 201,
            body: "<html>invalid response</html>",
          });
        if (code === "mismatched 201")
          return route.fulfill({
            status: 201,
            json: {
              success: true,
              data: {
                id: "sample",
                name: "Sample Planner",
                email: "other@example.com",
              },
            },
          });
        if (code === "timeout") {
          // Let the client's own AbortSignal expire without contacting the API.
          await release.promise;
          return route.abort();
        }
        return route.fulfill({
          status: code,
          headers: code === 429 ? { "Retry-After": "4" } : {},
          json: { success: false, error: { message: "private diagnostic" } },
        });
      });
      await fillTimedRegistration(page, email, password);
      const button = submitButton(page);
      const banner = page.locator("form").getByRole("alert");
      try {
        await button.click();
        if (code === "timeout") {
          await expect.poll(() => calls).toBe(1);
          await page.clock.runFor(19_999);
          await expect(page.locator("form")).toHaveAttribute(
            "aria-busy",
            "true",
          );
          await expect(
            page.getByRole("button", { name: /Creating your account/ }),
          ).toBeDisabled();
          await expect(banner).toHaveCount(0);
          await page.clock.runFor(1);
        }
        await expect(banner).toContainText(message);
      } finally {
        release.resolve();
      }
      await expect(banner).toBeFocused();
      await expect(page.getByText("private diagnostic")).toHaveCount(0);
      await expectRetained(page, email, password);
      if (code === 429) {
        await expect(button).toBeDisabled();
        await page.clock.runFor(3_999);
        await expect(banner).toBeVisible();
        await expect(button).toBeDisabled();
        await page.locator("#email").press("Enter");
        await expect(button).toBeDisabled();
        expect(calls).toBe(1);
        await page.clock.runFor(1);
        await expect(banner).toHaveCount(0);
      }
      await expect(button).toBeEnabled();
      // Give delayed retries a chance to fire before the user retries manually.
      await page.clock.runFor(30_000);
      await expect(button).toBeEnabled();
      expect(calls).toBe(1);
      await button.click();
      await expect(successHeading(page)).toBeFocused();
      await expect(banner).toHaveCount(0);
      expect(calls).toBe(2);
    },
  );
}

test("422 focuses the first invalid field and clears corrected server errors", async ({
  page,
}) => {
  let calls = 0;
  await page.route(api, (route) => {
    calls++;
    return route.fulfill({
      status: 422,
      json: {
        success: false,
        error: {
          details: [
            { field: "name", message: "Please check this name." },
            { field: "email", message: "Please check this address." },
          ],
        },
      },
    });
  });
  await fillTimedRegistration(page, email, password);
  await submitButton(page).click();
  await expect(page.locator("#name-description")).toHaveText(
    "Please check this name.",
  );
  await expect(page.locator("#email-description")).toHaveText(
    "Please check this address.",
  );
  await expectRetained(page, email, password);
  await page.clock.runFor(30_000);
  await expect(page.locator("#name")).toBeFocused();
  expect(calls).toBe(1);
  await page.locator("#name").fill("New Planner");
  await page.locator("#email").fill("new@example.com");
  await expect(page.locator("form").getByRole("alert")).toHaveCount(0);
  expect(calls).toBe(1);
});
