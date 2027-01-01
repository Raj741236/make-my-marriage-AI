import { test, expect, type Page } from "@playwright/test";
import { scan } from "./helpers/accessibility";
import { checkLayout } from "./helpers/viewports";
import { mockLogin, invalid, unavailable } from "./helpers/mock-login";

const password = " Fictional password ";
async function prepare(
  page: Page,
  email: string,
  ...codes: (number | "abort")[]
) {
  const mock = await mockLogin(page, ...codes);
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  return mock;
}

test("login masks passwords, sends one normalized request and redirects to onboarding", async ({
  page,
}) => {
  const mock = await prepare(page, "Test@Example.COM", 200);
  await page.getByRole("button", { name: "Show password" }).click();
  const secret = page.locator("#password");
  await expect(secret).toHaveAttribute("type", "text");
  const form = page.locator("form");
  const status = page.getByRole("status");
  await page.getByRole("button", { name: "Log in" }).dblclick();
  await expect(form).toHaveAttribute("aria-busy", "true");
  await expect(status).toHaveText("Logging in...");
  await expect(secret).toHaveAttribute("type", "password");
  await expect(secret).toBeDisabled();
  await expect(page.locator("#email")).toBeDisabled();
  await expect(
    page.getByRole("button", { name: "Show password" }),
  ).toBeDisabled();
  const forgot = page.getByRole("link", { name: "Forgot password?" });
  await expect(forgot).toBeDisabled();
  await expect(forgot).not.toHaveAttribute("href", /.+/);
  const pending = page.getByRole("button", { name: "Logging in..." });
  await expect(pending).toBeDisabled();
  await expect(pending.locator("svg")).toBeVisible();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");

  await expect.poll(() => mock.calls.length).toBe(1);
  expect(mock.calls[0].email).toBe("test@example.com");
  expect(mock.calls[0].password === password).toBe(true);
  mock.release();
  await expect(page).toHaveURL("/onboarding");
  expect(mock.calls.length).toBe(1);
});

for (const action of ["click", "Enter"]) {
  test(`login remasks a revealed password on invalid ${action} submission`, async ({
    page,
  }) => {
    const attempts = await prepare(page, "person@");
    const secret = page.locator("#password");
    await page.getByRole("button", { name: "Show password" }).click();
    await expect(secret).toHaveAttribute("type", "text");
    await expect(secret).toHaveAttribute("spellcheck", "false");
    await expect(secret).toHaveAttribute("autocorrect", "off");
    await expect(secret).toHaveAttribute("autocapitalize", "none");
    await expect(secret).toHaveAttribute("autocomplete", "current-password");
    if (action === "Enter") await secret.press("Enter");
    else await page.getByRole("button", { name: "Log in" }).click();
    await expect(page.locator("#email")).toBeFocused();
    await expect(secret).toHaveAttribute("type", "password");
    await expect(secret).toHaveValue(password);
    expect(attempts.calls.length).toBe(0);
  });
}

test("login recovers from network failure and waits for manual retry", async ({
  page,
}) => {
  await page.clock.install();
  const mock = await prepare(page, "test@example.com", "abort", 200);
  const submit = page.getByRole("button", { name: "Log in" });
  await submit.click();
  const banner = page.locator("form").getByRole("alert");
  await expect(banner).toContainText("couldn’t confirm login");
  await expect(banner).toBeFocused();
  await expect(submit).toBeEnabled();
  await expect(page.locator("#password")).toHaveValue(password);
  await page.clock.fastForward(30000);
  expect(mock.calls.length).toBe(1);
  mock.release(1);
  await submit.click();
  await expect(page).toHaveURL("/onboarding");
  expect(mock.calls.length).toBe(2);
});

test("login keeps fictional credentials out of unrelated requests, URLs, logs and browser storage", async ({
  page,
}) => {
  const mock = await mockLogin(page, 401);
  mock.release();
  const markers = ["previewmail47319", "previewpass58207"];
  const containsMarker = (value: string) =>
    markers.some((marker) => value.includes(marker));
  let exposed = false;
  page.on("console", (msg) => {
    exposed ||= containsMarker(msg.text());
  });
  page.on("framenavigated", (frame) => {
    exposed ||= containsMarker(frame.url());
  });
  page.on("request", (req) => {
    exposed ||=
      containsMarker(req.url()) ||
      ((req.method() !== "POST" ||
        new URL(req.url()).pathname !== "/api/v1/auth/login" ||
        new URL(req.url()).origin !== new URL(page.url()).origin) &&
        containsMarker(req.postData() ?? ""));
  });
  await page.goto("/login");
  await page.locator("#email").fill(markers[0] + "@example.com");
  await page.locator("#password").fill(markers[1]);
  await page.keyboard.press("Enter");
  await expect(page.locator("form").getByRole("alert")).toHaveText(invalid);
  const stored = await page.evaluate((keys) => {
    const data = JSON.stringify([localStorage, sessionStorage, location.href]);
    return keys.some((key) => data.includes(key));
  }, markers);
  expect(stored).toBe(false);
  expect(containsMarker(JSON.stringify(await page.context().cookies()))).toBe(
    false,
  );
  expect(exposed).toBe(false);
});

test("login keeps inputs on rejection, throttling and service outage", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  const mock = await prepare(page, "INVALID@Example.COM", 401, 429, 503);
  const secret = page.locator("#password");
  const banner = page.locator("form").getByRole("alert");
  for (const [i, message] of [
    invalid,
    "Too many attempts. Try again at",
    unavailable,
  ].entries()) {
    await secret.press("Enter");
    await expect(page.getByRole("status")).toHaveText("Logging in...");
    mock.release(i);
    await expect(banner).toContainText(message);
    await expect(banner).toBeFocused();
    await expect(secret).toHaveAttribute("type", "password");
    await expect(secret).toHaveValue(password);
    await expect(page.locator("#email")).toHaveValue("INVALID@Example.COM");
    await checkLayout(page);
  }
  await secret.fill("Another example");
  await expect(banner).toHaveCount(0);
});

test("login locks same-tick submissions and cancels the request on navigation", async ({
  page,
}) => {
  const mock = await prepare(page, "test@example.com", 401);
  const cancelled = page.waitForEvent("requestfailed", (req) =>
    req.url().endsWith("/api/v1/auth/login"),
  );
  await page.locator("form").evaluate((form: HTMLFormElement) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect.poll(() => mock.calls.length).toBe(1);
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL("/register");
  mock.release();
  await cancelled;
  expect(mock.calls.length).toBe(1);
});

test("login invalid credentials banner passes accessibility checks", async ({
  page,
}) => {
  const mock = await prepare(page, "test@example.com", 401);
  mock.release();
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator("form").getByRole("alert")).toHaveText(invalid);
  await scan(page, "login invalid credentials");
});
