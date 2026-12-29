import { expect, type Page } from "@playwright/test";
export const sampleEmail = "planner@example.com";
export const samplePassword = "only-for-browser-tests";

// A missing or extra action must never send an unintended registration to Atlas.
export async function mockRegistration(page: Page, ...statuses: number[]) {
  const pending = Promise.withResolvers<void>();
  const requests: {
    method: string;
    keys: string[];
    name: string;
    email: string;
    passwordMatches: boolean;
  }[] = [];
  await page.route("**/api/v1/auth/register", async (route) => {
    const request = route.request();
    const payload = request.postDataJSON();
    const { name, email, password } = payload;
    const index = requests.length;
    requests.push({
      method: request.method(),
      keys: Object.keys(payload).sort(),
      name,
      email,
      passwordMatches: password === samplePassword,
    });
    if (index === 0) await pending.promise;
    const status = statuses[index];
    if (!status) return route.abort();
    return route.fulfill({
      status,
      headers: status === 429 ? { "Retry-After": "60" } : {},
      json:
        status === 201
          ? {
              success: true,
              data: {
                name,
                id: "sample",
                email,
              },
            }
          : { success: false, error: { message: "Unavailable" } },
    });
  });
  return {
    release: () => pending.resolve(),
    verify: (emails = statuses.map(() => sampleEmail)) => {
      expect(emails).toHaveLength(statuses.length);
      expect(requests).toEqual(
        emails.map((email) => ({
          method: "POST",
          keys: ["email", "name", "password"],
          name: "Sample Planner",
          email,
          passwordMatches: true,
        })),
      );
    },
  };
}
