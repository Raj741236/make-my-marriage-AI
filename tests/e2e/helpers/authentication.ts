import { expect, type Page } from "@playwright/test";

const api = "/api/v1/auth/";
async function checkMobileFailures(page: Page) {
  await page.setViewportSize({ width: 390, height: 844 });
  const open = page.getByRole("button", { name: "Open menu" });
  const menu = page.locator("#mobile-nav");
  const logout = menu.getByRole("button", { name: "Log out", exact: true });
  for (const method of ["touch", "keyboard"]) {
    const gate = Promise.withResolvers<void>();
    await page.route(
      "**/api/v1/auth/logout",
      async (route) => {
        await gate.promise;
        await route.fulfill({ status: 503 });
      },
      { times: 1 },
    );
    try {
      if (method === "touch") {
        await open.tap();
        await logout.tap();
      } else {
        await open.press("Enter");
        for (let i = 0; i < 4; i++) await page.keyboard.press("Tab");
        await expect(logout).toBeFocused();
        await page.keyboard.press("Enter");
      }
      await expect(
        menu.getByRole("button", { name: "Logging out…" }),
      ).toBeDisabled({ timeout: 3000 });
    } finally {
      gate.resolve();
    }
    const alert = menu.getByRole("alert");
    await expect(alert).toContainText("Logout failed");
    await expect(alert).toBeInViewport({ ratio: 1 });
    await expect(logout).toBeEnabled();
    if (method === "keyboard") await expect(logout).toBeFocused();
    expect((await page.request.get(api + "session")).status()).toBe(200);
    if (method === "touch")
      await page.getByRole("button", { name: "Close menu" }).tap();
  }
}

async function checkStaleTab(page: Page, email: string, password: string) {
  const second = await page.context().newPage();
  try {
    // Both tabs open login before either signs in. The second login replaces the shared cookie.
    await second.goto("/login");
    await login(page, email, password);
    let posts = 0;
    page.on("request", (req) => {
      if (req.url().endsWith(api + "logout")) posts++;
    });
    // Simulate a failed focus check, then allow revalidation after logout.
    await page.route("**/api/v1/auth/session", (route) =>
      posts ? route.continue() : route.fulfill({ status: 503 }),
    );
    await second.bringToFront();
    await second.locator("#email").fill(email);
    await second.locator("#password").fill(password);
    await second.getByRole("button", { name: "Log in" }).click();
    await expect(second).toHaveURL("/onboarding");
    await page.bringToFront();
    const logout = page.getByRole("button", { name: "Log out" });
    const rejected = page.waitForResponse("**/api/v1/auth/logout");
    const refreshed = page.waitForEvent("load");
    await logout.click();
    expect((await rejected).status()).toBe(403);
    await refreshed;
    await expect(logout).toBeVisible();
    expect(posts).toBe(1);
    expect((await second.request.get(api + "session")).status()).toBe(200);
    const retry = page.waitForResponse("**/api/v1/auth/logout");
    await logout.click();
    expect((await retry).status()).toBe(204);
    await expect(
      page.locator("header").getByRole("link", { name: "Log in" }),
    ).toBeVisible();
    expect((await second.request.get(api + "session")).status()).toBe(401);
  } finally {
    await second.close();
  }
}
async function login(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.locator("#email").fill(email.toUpperCase());
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
  await expect(page).toHaveURL("/onboarding");
  await page.goto("/");
  await expect(
    page.locator("header").getByText("Hi, Sample Planner").first(),
  ).toBeVisible();
}

export async function checkAuthentication(
  page: Page,
  email: string,
  password: string,
) {
  const first = page.context();
  const origin = new URL(page.url()).origin;
  await page.goto("/login");
  await page.locator("#email").fill(email);
  await page.locator("#password").fill("Wrong example");
  await page.keyboard.press("Enter");
  await expect(page.locator("form").getByRole("alert")).toContainText(
    "Incorrect email or password",
  );
  await login(page, email, password);
  const session = await first.request.get(api + "session");
  expect(session.status()).toBe(200);
  const { data } = await session.json();
  expect(data.user.name).toBe("Sample Planner");
  expect(data.membership).toBeNull();
  expect(data.csrfToken).toBeTruthy();
  const cookie = (await first.cookies()).find((c) => c.name === "mmm-session");
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.sameSite).toBe("Lax");
  expect(JSON.stringify(data).includes(cookie!.value)).toBe(false);
  await page.reload();
  await expect(page.getByRole("button", { name: "Log out" })).toBeVisible();
  await page.route(
    "**/api/v1/auth/logout",
    (route) => route.fulfill({ status: 403 }),
    { times: 1 },
  );
  await page.getByRole("button", { name: "Log out" }).click();
  await expect(page.locator("header").getByRole("alert")).toContainText(
    "Logout failed",
  );
  await expect(page.getByRole("button", { name: "Log out" })).toBeEnabled();
  for (const url of ["/login", "/register"]) {
    await page.goto(url);
    await expect(page).toHaveURL("/onboarding");
  }
  await page.goto("/");
  const headers = { origin, "X-MMM-Request": "1" };
  expect((await first.request.post(api + "logout", { headers })).status()).toBe(
    403,
  );
  expect((await first.request.get(api + "session")).status()).toBe(200);
  const other = await first
    .browser()!
    .newContext({ baseURL: origin, hasTouch: true });
  try {
    const device = await other.newPage();
    await login(device, email, password);
    expect((await first.request.get(api + "session")).status()).toBe(401);
    expect(
      (
        await first.request.post(api + "logout", {
          headers: { ...headers, "X-CSRF-Token": data.csrfToken },
        })
      ).status(),
    ).toBe(401);
    expect((await other.request.get(api + "session")).status()).toBe(200);
    await page.reload();
    await expect(
      page.locator("header").getByRole("link", { name: "Log in" }),
    ).toBeVisible();
    await checkMobileFailures(device);
    await expect(device.locator("#mobile-nav")).toContainText(
      "Hi, Sample Planner",
    );
    await device.getByRole("button", { name: "Log out" }).click();
    await expect
      .poll(async () => (await other.request.get(api + "session")).status())
      .toBe(401);
    expect((await other.cookies()).some((c) => c.name === "mmm-session")).toBe(
      false,
    );
  } finally {
    await other.close();
  }
  await checkStaleTab(page, email, password);
}
