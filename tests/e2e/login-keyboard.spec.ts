import { test, expect, type Locator } from "@playwright/test";

async function checkFocus(control: Locator) {
  await expect(control).toBeFocused({ timeout: 3000 });
  await expect(control).toHaveCSS("outline-style", "solid");
  // Outline widths snap to physical pixels at fractional display scaling.
  await expect
    .poll(() =>
      control.evaluate((el) => parseFloat(getComputedStyle(el).outlineWidth)),
    )
    .toBeGreaterThanOrEqual(2);
  await expect
    .poll(() =>
      control.evaluate((el) => parseFloat(getComputedStyle(el).outlineOffset)),
    )
    .toBeGreaterThanOrEqual(2);
  await expect
    .poll(
      () =>
        control.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const style = getComputedStyle(el);
          const ring =
            parseFloat(style.outlineWidth) + parseFloat(style.outlineOffset);
          return (
            r.top >= ring - 1 &&
            r.bottom <= innerHeight - ring + 1 &&
            r.left >= ring - 1 &&
            r.right <= document.documentElement.clientWidth - ring + 1
          );
        }),
      {
        message: "The full focus outline should fit inside the viewport",
        timeout: 3000,
      },
    )
    .toBe(true);
}

for (const [width, height] of [
  [320, 568],
  [390, 420],
  [568, 320],
  [768, 1024],
  [1024, 600],
  [1440, 900],
]) {
  test(`login forward and reverse keyboard navigation at ${width}x${height}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height });
    await page.goto("/login");
    const email = page.locator("#email");
    const password = page.locator("#password");
    const toggle = page.locator('button[aria-controls="password"]');
    const controls = [
      page.getByRole("link", { name: "Make My Marriage" }),
      page.getByRole("link", { name: "Back to home" }),
      email,
      password,
      toggle,
      page.getByRole("link", { name: "Forgot password?" }),
      page.getByRole("button", { name: "Log in" }),
      page.getByRole("link", { name: "Create an account" }),
    ];
    await expect(email).toBeEnabled();
    await page.evaluate(() => document.fonts.ready.then(() => true));
    for (const control of controls) {
      await page.keyboard.press("Tab");
      await checkFocus(control);
      if (control === email) await page.keyboard.type("test@example.com");
      if (control === password) await page.keyboard.type("Preview only");
      if (control === toggle) {
        await expect(toggle).toHaveAccessibleName("Show password");
        await page.keyboard.press("Space");
        await expect(toggle).toHaveAccessibleName("Hide password");
        await expect(password).toHaveAttribute("type", "text");
        await page.keyboard.press("Enter");
        await expect(password).toHaveAttribute("type", "password");
        await expect(toggle).toHaveAccessibleName("Show password");
      }
    }
    for (const control of controls.slice(0, -1).reverse()) {
      await page.keyboard.press("Shift+Tab");
      await checkFocus(control);
    }
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL("/");
  });
}

test("keyboard navigation reveals an enlarged focus outline beyond the scroll margin", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 320 });
  await page.goto("/login");
  await page.addStyleTag({
    content:
      "#password:focus-visible { outline-width: 7px; outline-offset: 6px; }",
  });
  const email = page.locator("#email");
  const password = page.locator("#password");
  await email.fill("test@example.com");
  await page.evaluate(() => document.fonts.ready.then(() => true));
  // Leave the control visible with only 9px of room for its larger outline.
  await password.evaluate((el) => {
    window.scrollBy(0, el.getBoundingClientRect().bottom - innerHeight + 9);
  });
  await page.keyboard.press("Tab");
  await checkFocus(password);
});

test("keyboard-only login corrects invalid credentials and continues to registration", async ({
  page,
}) => {
  await page.goto("/login");
  const email = page.locator("#email");
  const password = page.locator("#password");
  await expect(email).toBeEnabled();
  for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
  await expect(email).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(email).toHaveAccessibleDescription("Email address is required.");
  await page.keyboard.type("invalid@example.com");
  await page.keyboard.press("Tab");
  await expect(password).toBeFocused();
  await page.keyboard.type("Preview only");
  await page.keyboard.press("Enter");
  const banner = page.locator("form").getByRole("alert");
  await expect(banner).toBeFocused();
  await checkFocus(banner);
  await page.keyboard.press("Tab");
  await expect(email).toBeFocused();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("test@example.com");
  await expect(banner).toHaveCount(0);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toContainText(
    "Login preview completed",
  );
  await checkFocus(page.getByRole("status"));
  await page.keyboard.press("Tab");
  await checkFocus(page.getByRole("link", { name: "Create an account" }));
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/register");
});
