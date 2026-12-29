import type { Page } from "@playwright/test";

export async function guardRegistration(page: Page, loseFirstResponse = false) {
  const api = "**/api/v1/auth/register";
  const gate = Promise.withResolvers<boolean>();
  const requests: string[] = [];
  let allowed = 1;
  let body: unknown;
  let status: number | undefined;
  // Page routes take priority. Keep a fallback until context teardown to
  // block late submissions once the page handler has been removed.
  await page.context().route(api, (route) => route.abort());
  await page.route(api, async (route) => {
    requests.push(route.request().method());
    if (requests.length !== allowed || !(await gate.promise))
      return route.abort();
    // Keep the handler active until the server finishes writing.
    const response = await route.fetch({ maxRedirects: 0 });
    status = response.status();
    body = await response.json();
    if (loseFirstResponse && requests.length === 1) return route.abort();
    await route.fulfill({ response });
  });
  return {
    requests,
    get body() {
      return body;
    },
    allowRetry() {
      allowed++;
    },
    get status() {
      return status;
    },
    allow: () => gate.resolve(true),
    async drain() {
      gate.resolve(false);
      await page.unrouteAll({ behavior: "wait" });
    },
  };
}
