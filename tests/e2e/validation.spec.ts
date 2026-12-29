import { test, expect } from "@playwright/test";
import { guardRegistration } from "./registration-requests";

test("failed pending checks cancel the held POST and duplicate requests", async ({
  page,
}) => {
  const registration = await guardRegistration(page);
  await page.goto("/register");
  const results = page.evaluate(async () => {
    const submit = () =>
      fetch("/api/v1/auth/register", { method: "POST" }).then(
        (r) => r.status,
        () => "aborted",
      );
    return Promise.all([submit(), submit()]);
  });
  try {
    await expect.poll(() => registration.requests.length).toBe(2);
    // Leave without allowing the POST, just as a failed UI assertion would.
  } finally {
    await registration.drain();
  }
  expect(await results).toEqual(["aborted", "aborted"]);
  expect(registration.status).toBeUndefined();
});

test("invalid fields block registration without sending a request", async ({
  page,
}) => {
  let calls = 0;
  await page.route("**/api/v1/auth/register", (route) => {
    calls++;
    return route.abort();
  });
  await page.goto("/register");
  const submit = page.getByRole("button", { name: "Create account" });
  await expect(submit).toBeEnabled();
  // A final empty live region alone would miss a transient announcement.
  const status = page.getByRole("status");
  await expect(status).toBeEmpty();
  const statusChanges = await status.evaluateHandle((node) => {
    let changes = 0;
    const observer = new MutationObserver((records) => {
      changes += records.length;
    });
    observer.observe(node, {
      childList: true,
      characterData: true,
      subtree: true,
    });
    return () => {
      changes += observer.takeRecords().length;
      observer.disconnect();
      return changes;
    };
  });
  await submit.click();
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(5);
  await expect(page.locator("#name")).toBeFocused();
  const password = "fictional-test-password";
  await page.locator("#name").fill("Sample Planner");
  await page.locator("#email").fill("sample@example.com");
  await page.locator("#password").fill(password);
  await page.locator("#confirm-password").fill(password);
  await submit.click();
  await expect(page.locator("#terms-error")).toBeVisible();
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(1);
  await page.locator("#accepted").check();
  for (const [id, value, message, valid] of [
    ["name", " A ", "at least 2", "Sample Planner"],
    ["name", "a".repeat(101), "100 characters", "Sample Planner"],
    ["email", "invalid", "valid email", "sample@example.com"],
    [
      "email",
      "a".repeat(243) + "@example.com",
      "254 characters",
      "sample@example.com",
    ],
    ["password", "short", "12–128", password],
    ["password", "a".repeat(129), "12–128", password],
    [
      "confirm-password",
      "different-password",
      "Passwords do not match",
      password,
    ],
  ]) {
    const field = page.locator("#" + id);
    await field.fill(value);
    await submit.click();
    await expect(page.locator("#" + id + "-description")).toContainText(
      message,
    );
    await expect(field).toBeFocused();
    await field.fill(valid);
  }
  await expect(page.locator('[aria-invalid="true"]')).toHaveCount(0);
  expect(await statusChanges.evaluate((read) => read())).toBe(0);
  expect(calls).toBe(0);
});

test("password visibility controls are independent", async ({ page }) => {
  await page.goto("/register");
  const password = page.locator("#password");
  const confirm = page.locator("#confirm-password");
  await page
    .getByRole("button", { name: "Show password", exact: true })
    .click();
  await expect(password).toHaveAttribute("type", "text");
  await expect(confirm).toHaveAttribute("type", "password");
  await page.getByRole("button", { name: "Show confirm password" }).click();
  await page
    .getByRole("button", { name: "Hide password", exact: true })
    .click();
  await expect(password).toHaveAttribute("type", "password");
  await expect(confirm).toHaveAttribute("type", "text");
});
