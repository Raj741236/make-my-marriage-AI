import { mockLogin, unavailable } from "./mock-login";
import { expect, type Page } from "@playwright/test";
import { checkLayout } from "./viewports";

export async function checkLoginStates(page: Page) {
  const submit = page.locator("form button[type=submit]");
  const email = page.locator("#email");
  const password = page.locator("#password");
  const alerts = page.locator("form").getByRole("alert");
  const status = page.getByRole("status");
  const mock = await mockLogin(page, 401, 503);
  await checkLayout(page);
  const header = page.locator("main header");
  const logo = header.getByRole("link", { name: "Make My Marriage" });
  const home = header.getByRole("link", { name: "Back to home" });
  const brand = await logo.boundingBox();
  const back = await home.boundingBox();
  expect(
    brand &&
      back &&
      (brand.x + brand.width <= back.x + 1 ||
        brand.y + brand.height <= back.y + 1),
  ).toBeTruthy();
  for (const control of await page
    .locator("main a, main input, main button")
    .all()) {
    await control.scrollIntoViewIfNeeded();
    await expect(control).toBeInViewport({ ratio: 0.95 });
  }
  await email.fill("a".repeat(255));
  await submit.click();
  await expect(alerts).toHaveCount(2);
  await expect(email).toHaveAccessibleDescription(/254 characters/);
  await checkLayout(page);
  await email.fill("invalid@example.com");
  await password.fill("Fictional test password");
  await submit.click();
  await expect(submit).toHaveText("Logging in...");
  await expect(submit).toBeDisabled();
  await checkLayout(page);
  mock.release();
  await expect(alerts).toContainText("Incorrect email or password");
  await expect(alerts).toBeFocused();
  await expect(alerts).toBeInViewport({ ratio: 0.95 });
  await checkLayout(page);
  await email.fill("corrected@example.com");
  await submit.click();
  await expect(submit).toBeDisabled();
  mock.release(1);
  await expect(alerts).toHaveText(unavailable);
  await expect(alerts).toBeFocused();
  await expect(alerts).toBeInViewport({ ratio: 0.95 });
  await expect(status).toBeEmpty();
  await checkLayout(page);
}
