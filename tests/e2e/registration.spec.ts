import { setTimeout as pause } from "node:timers/promises";
import { expect } from "@playwright/test";
import { test } from "./helpers/test-accounts";
import { checkAuthentication } from "./helpers/authentication";
import {
  fillRegistration,
  successHeading,
  submitButton,
} from "./helpers/registration-form";

for (const method of ["double click", "Enter"]) {
  test(
    "registration through Next.js using " + method,
    async ({ page, accounts }) => {
      const { email, password, registration, verifyCreated } = accounts;
      await fillRegistration(page, email.toUpperCase(), password);
      const button = submitButton(page);
      if (method === "double click") await button.dblclick();
      else await page.locator("#confirm-password").press("Enter");
      await expect(
        page.getByRole("button", { name: /Creating your account/ }),
      ).toBeDisabled();
      await expect(page.locator("#email")).toBeDisabled();
      registration.allow();
      await expect(successHeading(page)).toBeFocused();
      await expect(
        page.getByText("Your account has been created successfully."),
      ).toBeVisible();
      await verifyCreated(email);
      if (process.env.npm_lifecycle_event === "test:e2e:headed")
        await pause(2500);
      if (method === "double click") {
        await page.getByRole("link", { name: "Back to homepage" }).click();
        await expect(page).toHaveURL("/");
      } else {
        await page.reload();
        await expect(button).toBeEnabled();
        await checkAuthentication(page, email, password);
      }
      expect(registration.requests).toEqual(["POST"]);
    },
  );
}
