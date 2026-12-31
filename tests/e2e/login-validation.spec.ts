import { mockLogin } from "./helpers/mock-login";
import { test, expect } from "@playwright/test";
import { scan } from "./helpers/accessibility";
import { checkLayout } from "./helpers/viewports";

for (const [width, height] of [
  [320, 568],
  [1440, 900],
]) {
  for (const [field, action, value] of [
    ["password", "Forgot password?", ""],
    ["email", "Forgot password?", ""],
    ["email", "Show password", ""],
    ["email", "Log in", ""],
    ["email", "Log in", "person@"],
    ["email", "Show password", "a".repeat(255)],
  ]) {
    test(`login pointer at ${width}px from ${field} (${value.length} chars) to ${action}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width, height });
      // Isolate validation movement from the button's intentional hover lift.
      await page.emulateMedia({ reducedMotion: "reduce" });
      await page.goto("/login");
      await page.evaluate(() => document.fonts.ready.then(() => true));
      const source = page.locator("#" + field);
      await source.click();
      if (value) await source.fill(value);
      const forgot = action === "Forgot password?";
      const target = page.getByRole(forgot ? "link" : "button", {
        name: action,
        exact: true,
      });
      await target.hover();
      const layoutTop = () =>
        target.evaluate((el) => el.getBoundingClientRect().top);
      const before = await layoutTop();
      // Keep the pointer fixed until blur validation has actually changed the DOM.
      await page.mouse.down();
      try {
        await expect(page.locator("#" + field + "-description")).toBeVisible();
        expect(await layoutTop()).toBe(before);
      } finally {
        await page.mouse.up();
      }
      if (forgot) {
        await expect(page).toHaveURL("/forgot-password");
      } else if (action === "Log in") {
        await expect(source).toBeFocused();
        await expect(page.locator("#password-description")).toBeVisible();
      } else {
        await expect(page.locator("#password")).toHaveAttribute("type", "text");
      }
    });
  }
}

test("login validates on blur and clears errors as fields are corrected", async ({
  page,
}) => {
  await page.goto("/login");
  const email = page.locator("#email");
  const password = page.locator("#password");
  await email.fill("person@");
  const errors = page.locator("form").getByRole("alert");
  await expect(errors).toHaveCount(0);
  await email.press("Tab");
  await expect(email).toHaveAccessibleDescription(
    "Enter a valid email address.",
  );
  await expect(password).toHaveAttribute("aria-invalid", "false");
  await password.press("Tab");
  await expect(password).toHaveAccessibleDescription("Password is required.");
  await email.fill("person@example.com");
  await expect(email).toHaveAttribute("aria-invalid", "false");
  await password.fill("x");
  await expect(errors).toHaveCount(0);
  const mock = await mockLogin(page, 401);
  mock.release();
  await password.press("Enter");
  await expect(errors).toContainText("Incorrect email");
  await expect(password).toHaveValue("x");
  await password.clear();
  await expect(page.getByRole("status")).toBeEmpty();
  await expect(password).toHaveAccessibleDescription("Password is required.");
});

test("login blocks invalid submissions and focuses the first invalid field on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  await page.goto("/login");
  const submit = page.getByRole("button", { name: "Log in" });
  const email = page.locator("#email");
  const password = page.locator("#password");
  await submit.click();
  await expect(email).toBeFocused();
  await expect(email).toHaveAccessibleDescription("Email address is required.");
  await expect(password).toHaveAccessibleDescription("Password is required.");
  await expect(page.locator("form").getByRole("alert")).toHaveCount(2);
  await checkLayout(page);
  await scan(page, "login errors");
  await email.fill("person@example.com");
  await submit.click();
  await expect(password).toBeFocused();
  await expect(page.getByRole("status")).toBeEmpty();
  expect(posts).toEqual([]);
});
