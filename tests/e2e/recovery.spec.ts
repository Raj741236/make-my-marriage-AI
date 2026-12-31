import { test, expect } from "@playwright/test";
import { scan } from "./helpers/accessibility";
const token = "a".repeat(43);
const url = "/reset-password#token=" + token;
const api = "**/api/v1/auth/";

test("request validation, resend cooldown and changing email on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.clock.install();
  let count = 0;
  await page.route(api + "forgot-password", (route) => {
    expect(route.request().postDataJSON()).toEqual({
      email: "sample@example.com",
    });
    count++;
    return route.fulfill({ status: 202, json: { success: true } });
  });
  await page.goto("/forgot-password");
  const email = page.getByLabel("Email address");
  await email.fill("invalid");
  await email.press("Enter");
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  expect(count).toBe(0);
  await scan(page, "invalid address");
  await email.fill("Sample@example.com");
  await page.clock.pauseAt(
    new Date(await page.evaluate(() => Date.now() + 2000)),
  );
  await email.press("Enter");
  await expect(page.getByText("Check your email.")).toBeVisible();
  await page.clock.runFor(29000);
  await expect(
    page.getByRole("button", { name: /Resend available/ }),
  ).toBeDisabled();
  await page.clock.resume();
  await expect(page.getByRole("button", { name: "Resend email" })).toBeEnabled({
    timeout: 3500,
  });
  await page.getByRole("button", { name: "Resend email" }).click();
  await expect(page.getByRole("status")).toContainText("Another reset link");
  expect(count).toBe(2);
  await scan(page, "check email");
  await page.getByText("Change email address").click();
  await expect(email).toBeEditable();
  await expect(
    page.getByRole("link", { name: "Back to log in" }),
  ).toHaveAttribute("href", "/login");
});

test("reset form checks confirmation, hides passwords and submits once", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 420 });
  await page.route(api + "reset-password/validate", (route) =>
    route.fulfill({ status: 204 }),
  );
  const newPassword = "A sample value!";
  let count = 0;
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route(api + "reset-password", async (route) => {
    count++;
    expect(route.request().postDataJSON()).toEqual({ token, newPassword });
    await gate;
    await route.fulfill({ status: count === 1 ? 503 : 204 });
  });
  await page.goto(url);
  const first = page.getByLabel("New password", { exact: true });
  const second = page.getByLabel("Confirm password", { exact: true });
  await first.fill(newPassword);
  await expect(page).toHaveURL("/reset-password");
  await second.fill("different");
  await second.press("Enter");
  await expect(page.getByText("Passwords do not match.")).toBeVisible();
  expect(count).toBe(0);
  await scan(page, "mismatch");
  for (const [input, label] of [
    [first, "new password"],
    [second, "confirm password"],
  ] as const) {
    await page.getByRole("button", { name: "Show " + label }).click();
    await expect(input).toHaveAttribute("type", "text");
    await page.getByRole("button", { name: "Hide " + label }).click();
    await expect(input).toHaveAttribute("type", "password");
  }
  await second.fill(newPassword);
  await page.getByRole("button", { name: "Show new password" }).click();
  await page.getByRole("button", { name: "Show confirm password" }).click();
  for (const input of [first, second])
    await expect(input).toHaveAttribute("type", "text");
  try {
    await second.press("Enter");
    await expect(
      page.getByRole("button", { name: /Resetting/ }),
    ).toBeDisabled();
    await expect(first).toBeDisabled();
    for (const input of [first, second])
      await expect(input).toHaveAttribute("type", "password");
    await page.keyboard.press("Enter");
  } finally {
    release();
  }
  await expect(page.getByRole("main").getByRole("alert")).toContainText(
    "temporarily unavailable",
  );
  expect(count).toBe(1);
  for (const input of [first, second]) {
    await expect(input).toHaveAttribute("type", "password");
    await expect(input).toHaveValue(newPassword);
  }
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByText("Password reset successful.")).toBeVisible();
  expect(count).toBe(2);
  await scan(page, "success");
});

test("missing, temporarily unavailable and expired links", async ({ page }) => {
  let checks = 0;
  await page.route(api + "reset-password/validate", (route) =>
    route.fulfill({ status: ++checks === 1 ? 503 : 204 }),
  );
  await page.route(api + "reset-password", (route) =>
    route.fulfill({ status: 410 }),
  );
  await page.goto("/reset-password");
  await expect(page.getByText("Reset link unavailable.")).toBeVisible();
  expect(checks).toBe(0);
  await scan(page, "unavailable");
  await page.getByRole("link", { name: "Request new reset link" }).click();
  await expect(page).toHaveURL("/forgot-password");
  await page.goto(url);
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await page.getByRole("button", { name: "Try again" }).click();
  for (const label of ["New password", "Confirm password"])
    await page.getByLabel(label, { exact: true }).fill("a test password");
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByText("Reset link unavailable.")).toBeVisible();
});
