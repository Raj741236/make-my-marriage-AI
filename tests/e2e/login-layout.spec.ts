import { mockLogin } from "./helpers/mock-login";
import { test, expect } from "@playwright/test";
import { checkLayout } from "./helpers/viewports";
import { scan } from "./helpers/accessibility";

for (const [width, height] of [
  [320, 568],
  [390, 844],
  [1440, 900],
]) {
  test("login layout at " + width + "px", async ({ page }, info) => {
    await page.setViewportSize({ width, height });
    await page.goto("/login");
    await expect(
      page.getByRole("heading", { name: "Welcome back." }),
    ).toBeVisible();
    await expect(page.locator("aside")).toBeVisible({ visible: width >= 1024 });
    await scan(page, "login");
    await checkLayout(page);
    if (width !== 320)
      await page.screenshot({
        path: info.outputPath("login.png"),
        fullPage: true,
      });
    if (width >= 1024) {
      const login = page.getByRole("button", { name: "Log in" });
      const background = await login.evaluate(
        (el) => getComputedStyle(el).backgroundColor,
      );
      await login.hover();
      await expect(login).not.toHaveCSS("background-color", background);
      const link = page.getByRole("link", { name: "Forgot password?" });
      const color = await link.evaluate((el) => getComputedStyle(el).color);
      await link.hover();
      await expect(link).not.toHaveCSS("color", color);
      await expect(link).toHaveCSS("text-decoration-line", "none");
      await expect(link).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    }
  });
}

test("login submits once by keyboard and keeps recovery links usable", async ({
  page,
}) => {
  const mock = await mockLogin(page, 401);
  mock.release();
  const posts: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") posts.push(request.url());
  });
  await page.goto("/login");
  const email = page.getByLabel("Email address");
  const password = page.locator("#password");
  await email.fill("preview@example.com");
  await page.keyboard.press("Tab");
  await expect(password).toBeFocused();
  await expect(password).toHaveAttribute("autocomplete", "current-password");
  await expect(password).toHaveAttribute("type", "password");
  await password.fill("Preview only");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("button", { name: "Show password" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(password).toHaveAttribute("type", "text");
  await page.keyboard.press("Space");
  await expect(password).toHaveAttribute("type", "password");
  await page.keyboard.press("Tab");
  const forgot = page.getByRole("link", { name: "Forgot password?" });
  await expect(forgot).toBeFocused();
  await page.keyboard.press("Tab");
  const login = page.getByRole("button", { name: "Log in" });
  await expect(login).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Incorrect email",
  );
  expect(posts.map((url) => new URL(url).pathname)).toEqual([
    "/api/v1/auth/login",
  ]);
  await forgot.click();
  await expect(page).toHaveURL("/forgot-password");
  await page.getByRole("link", { name: "Back to log in" }).click();
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL("/register");
  await page.getByRole("link", { name: "Log in" }).click();
  await expect(page).toHaveURL("/login");
  await page.getByRole("link", { name: "Back to home" }).click();
  await expect(page).toHaveURL("/");
});
