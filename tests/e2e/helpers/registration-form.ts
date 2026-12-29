import { expect, type Page } from "@playwright/test";

export const submitButton = (page: Page) =>
  page.getByRole("button", { name: "Create account" });
export const successHeading = (page: Page) =>
  page.getByRole("heading", { name: "Welcome to Make My Marriage!" });

// Let hydration finish before freezing time. Start every submission with
// the clock paused so browser actions and headed mode cannot consume a deadline.
export async function fillTimedRegistration(
  page: Page,
  email: string,
  password: string,
) {
  const start = Date.now();
  await page.clock.install({ time: start });
  await fillRegistration(page, email, password);
  await page.clock.pauseAt(start + 60_000);
}

export async function fillRegistration(
  page: Page,
  email: string,
  password: string,
) {
  await page.goto("/register");
  await expect(
    page.getByRole("heading", { name: "Create your account." }),
  ).toBeVisible();
  await page.locator("#name").fill("  Sample Planner  ");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.locator("#confirm-password").fill(password);
  await page.locator("#accepted").check();
}

export async function expectRetained(
  page: Page,
  email: string,
  password: string,
) {
  await expect(page.locator("#name")).toHaveValue("  Sample Planner  ");
  await expect(page.locator("#email")).toHaveValue(email);
  for (const field of ["#password", "#confirm-password"]) {
    expect((await page.locator(field).inputValue()) === password).toBe(true);
  }
  await expect(page.locator("#accepted")).toBeChecked();
  await expect(page.locator("form")).toHaveAttribute("aria-busy", "false");
  await expect(page.locator("#email")).toBeEnabled();
  await expect(successHeading(page)).toHaveCount(0);
}
