import { expect } from "@playwright/test";
import { test } from "./helpers/test-accounts";
import {
  fillTimedRegistration,
  submitButton,
  successHeading,
  expectRetained,
} from "./helpers/registration-form";

test.use({ loseFirstResponse: true });

test("a lost 201 does not retry, manual retry detects the account and a new email succeeds", async ({
  page,
  accounts,
}) => {
  const { email, corrected, password, registration, count, verifyCreated } =
    accounts;
  await fillTimedRegistration(page, email, password);
  const button = submitButton(page);
  registration.allow();
  await button.click();
  const banner = page
    .locator("form")
    .getByRole("alert")
    .filter({ hasText: "We couldn’t confirm registration." });
  await expect(banner).toBeVisible();
  await expect(banner).toBeFocused();
  await expectRetained(page, email, password);
  const originalId = await verifyCreated(email);
  await page.clock.runFor(30_000);
  expect(registration.requests).toEqual(["POST"]);

  const input = page.locator("#email");
  await input.fill(email.toUpperCase());
  registration.allowRetry();
  await button.click();
  await expect(page.locator("#email-description")).toHaveText(
    "An account with this email already exists.",
  );
  await expect(banner).toHaveCount(0);
  expect(registration.status).toBe(409);
  expect(await count(email)).toBe(1);
  await expectRetained(page, email.toUpperCase(), password);
  await page.clock.runFor(30_000);
  await expect(input).toBeFocused();
  expect(registration.requests).toEqual(["POST", "POST"]);

  await input.fill(corrected);
  await expect(page.locator("#email-description")).toHaveCount(0);
  registration.allowRetry();
  await button.click();
  await expect(successHeading(page)).toBeFocused();
  expect(await verifyCreated(corrected)).not.toBe(originalId);
  expect(await count(email)).toBe(1);
  expect(registration.requests).toEqual(["POST", "POST", "POST"]);
});
