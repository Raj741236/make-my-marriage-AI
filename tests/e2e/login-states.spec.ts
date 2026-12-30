import { test, expect, type Page } from "@playwright/test";
import { scan } from "./helpers/accessibility";
import { checkLayout } from "./helpers/viewports";

const password = " Fictional password ";
const invalid = "Incorrect email or password. Please try again.";
const complete =
  "Login preview completed. Authentication is not connected yet.";

async function prepare(page: Page, email: string) {
  const start = Date.now();
  await page.clock.install({ time: start });
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill(password);
  await page.clock.pauseAt(start + 60_000);
  const attempts = await page.evaluateHandle(() => {
    const counts = { starts: 0, cancelled: 0 };
    window.addEventListener("mmm:login-preview", (event) => {
      counts.starts++;
      const signal: AbortSignal = (event as CustomEvent).detail.signal;
      signal.addEventListener("abort", () => counts.cancelled++, {
        once: true,
      });
    });
    return counts;
  });
  return () => attempts.jsonValue();
}

test("login waits 1500ms, masks the password and ignores duplicate submissions", async ({
  page,
}) => {
  let sentRequest = false;
  page.on("request", (request) => {
    if (request.method() === "POST" || request.url().includes("/api/"))
      sentRequest = true;
  });
  const attempts = await prepare(page, "test@example.com");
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
  await page.clock.runFor(1499);
  await expect(pending).toBeDisabled();
  await page.clock.runFor(1);
  await expect(status).toHaveText(complete);
  await expect(form).toHaveAttribute("aria-busy", "false");
  await expect(secret).toBeEnabled();
  await expect(forgot).toHaveAttribute("href", "/forgot-password");
  await expect(page).toHaveURL("/login");
  expect((await attempts()).starts).toBe(1);
  expect(sentRequest).toBe(false);
  await expect(page.locator("#email")).toHaveValue("test@example.com");
  await expect(secret).toHaveValue("");
  await page.getByRole("button", { name: "Show password" }).click();
  await expect(secret).toHaveValue("");
  await secret.press("Enter");
  await expect(secret).toHaveAccessibleDescription("Password is required.");
  expect((await attempts()).starts).toBe(1);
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
    expect((await attempts()).starts).toBe(0);
  });
}

test("login recovers from a rejected preview and waits for a manual retry", async ({
  page,
}) => {
  const attempts = await prepare(page, "test@example.com");
  await page.evaluate(() => {
    window.addEventListener(
      "mmm:login-preview",
      (event) => {
        event.preventDefault();
        (event as CustomEvent).detail.reject(new Error("Simulated failure"));
      },
      { once: true },
    );
  });
  const submit = page.getByRole("button", { name: "Log in" });
  await submit.click();
  const banner = page.locator("form").getByRole("alert");
  await expect(banner).toHaveText(
    "We couldn’t complete the login preview. Please try again.",
  );
  await expect(banner).toBeFocused();
  await expect(submit).toBeEnabled();
  await expect(page.locator("#email")).toHaveValue("test@example.com");
  await expect(page.locator("#password")).toHaveValue(password);
  await page.clock.runFor(30_000);
  expect((await attempts()).starts).toBe(1);
  await submit.click();
  await expect(page.getByRole("status")).toHaveText("Logging in...");
  await page.clock.runFor(1500);
  await expect(page.getByRole("status")).toHaveText(complete);
  await expect(banner).toHaveCount(0);
});

test("login keeps fictional credentials out of requests, URLs, logs and browser storage", async ({
  page,
}) => {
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
      containsMarker(req.url()) || containsMarker(req.postData() ?? "");
  });
  await page.goto("/login");
  await page.locator("#email").fill(markers[0] + "@example.com");
  await page.locator("#password").fill(markers[1]);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("status")).toHaveText(complete);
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

test("login rejects the preview address, allows manual correction and never retries automatically", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  const attempts = await prepare(page, "INVALID@Example.COM");
  const secret = page.locator("#password");
  const email = page.locator("#email");
  const banner = page.locator("form").getByRole("alert");
  const busy = page.getByRole("button", { name: "Logging in..." });
  await secret.press("Enter");
  await expect(busy).toBeDisabled();
  await expect(busy.locator("svg")).toHaveCSS("animation-name", "none");
  await checkLayout(page);
  await page.clock.runFor(1500);
  await expect(banner).toHaveText(invalid);
  await expect(banner).toBeFocused();
  await expect(email).toHaveValue("INVALID@Example.COM");
  await expect(secret).toHaveValue(password);
  await expect(secret).toHaveAttribute("type", "password");
  await checkLayout(page);
  await page.clock.runFor(30_000);
  expect((await attempts()).starts).toBe(1);
  await secret.fill("Another example");
  await expect(banner).toHaveCount(0);
  await secret.press("Enter");
  await expect(busy).toBeDisabled();
  await page.clock.runFor(1500);
  await expect(banner).toBeFocused();
  await email.fill("corrected@example.com");
  await expect(banner).toHaveCount(0);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(busy).toBeDisabled();
  await page.clock.runFor(1500);
  await expect(page.getByRole("status")).toHaveText(complete);
  expect((await attempts()).starts).toBe(3);
});

test("login skips simulation on invalid input and cancels it on navigation", async ({
  page,
}) => {
  const attempts = await prepare(page, "person@");
  const submit = page.getByRole("button", { name: "Log in" });
  await submit.click();
  await expect(page.locator("#email")).toBeFocused();
  await expect(page.getByRole("status")).toBeEmpty();
  expect((await attempts()).starts).toBe(0);
  await page.locator("#email").fill("test@example.com");
  // Dispatch both submissions before React can disable the fieldset.
  await page.locator("form").evaluate((form: HTMLFormElement) => {
    form.requestSubmit();
    form.requestSubmit();
  });
  await expect(page.getByRole("status")).toHaveText("Logging in...");
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL("/register");
  await expect.poll(attempts).toEqual({ starts: 1, cancelled: 1 });
});

test("login invalid credentials banner passes accessibility checks", async ({
  page,
}) => {
  await page.goto("/login");
  await page.locator("#email").fill("invalid@example.com");
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page.locator("form").getByRole("alert")).toHaveText(invalid);
  await scan(page, "login invalid credentials");
});
