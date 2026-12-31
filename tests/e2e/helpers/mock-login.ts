import type { Page } from "@playwright/test";

export const loginUrl = "**/api/v1/auth/login";
export const invalid = "Incorrect email or password. Please try again.";
export const unavailable =
  "Login is temporarily unavailable. Please try again later.";

// Explicit gates let tests inspect the pending UI without a delay in the app.
export async function mockLogin(
  page: Page,
  ...responses: (number | "abort")[]
) {
  const steps = responses.map(() => Promise.withResolvers<void>());
  const calls: { email: string; password: string }[] = [];
  await page.route(loginUrl, async (route) => {
    const i = calls.push(route.request().postDataJSON()) - 1;
    const status = responses[i];
    if (!status || status === "abort") return route.abort();
    await steps[i].promise;
    await route.fulfill({
      status,
      headers: { "Retry-After": "60" },
      json:
        status === 200
          ? { success: true, data: { user: { id: "sample", name: "Sample" } } }
          : { success: false },
    });
  });
  return { calls, release: (index = 0) => steps[index].resolve() };
}
