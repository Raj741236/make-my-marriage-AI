import { test, expect } from "@playwright/test";
import { scan } from "./helpers/accessibility";

for (const width of [375, 1280]) {
  test(`login accessibility across five states at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 840 });
    await page.goto("/login");
    const email = page.getByLabel("Email address");
    const password = page.getByLabel("Password", { exact: true });
    const submit = page.getByRole("button", { name: "Log in" });
    const form = page.locator("form");
    const status = page.getByRole("status");
    await expect(submit).toBeEnabled();
    for (const field of [email, password])
      await expect(field).toHaveAttribute("required", "");
    await scan(page, "default");
    await submit.click();
    await expect(email).toBeFocused();
    await expect(email).toHaveAccessibleDescription(
      "Email address is required.",
    );
    await expect(password).toHaveAccessibleDescription("Password is required.");
    await scan(page, "validation errors");
    await email.fill("invalid@example.com");
    await password.fill("Example password");
    // Pause this attempt without changing the clock used by axe or the page.
    const release = await page.evaluateHandle(() => {
      let finish: (() => void) | undefined;
      window.addEventListener(
        "mmm:login-preview",
        (event) => {
          event.preventDefault();
          finish = (event as CustomEvent).detail.finish;
        },
        { once: true },
      );
      return () => {
        if (!finish) throw new Error("Login preview did not start");
        finish();
      };
    });
    await submit.click();
    await expect(status).toHaveText("Logging in...");
    await expect(form).toHaveAttribute("aria-busy", "true");
    await scan(page, "pending");
    await expect(form).toHaveAttribute("aria-busy", "true");
    await release.evaluate((resume) => resume());
    await expect(form.getByRole("alert")).toBeFocused();
    await scan(page, "invalid credentials");
    await email.fill("test@example.com");
    await submit.click();
    await expect(status).toHaveText("Logging in...");
    await expect(status).toContainText("Login preview completed");
    await scan(page, "completed preview");
  });
}

test("login live region updates once per valid attempt and clears stale messages", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/login");
  const submit = page.getByRole("button", { name: "Log in" });
  const form = page.locator("form");
  const status = page.getByRole("status");
  await expect(submit).toBeEnabled();
  // Record inserted nodes so even a message removed in the same tick is observed.
  const messages = await status.evaluateHandle((el) => {
    const updates: string[] = [];
    const observer = new MutationObserver((records) => {
      for (const record of records) {
        for (const node of record.addedNodes) {
          if (node.textContent) updates.push(node.textContent);
        }
        if (record.type === "characterData" && record.target.textContent)
          updates.push(record.target.textContent);
      }
    });
    observer.observe(el, {
      subtree: true,
      childList: true,
      characterData: true,
    });
    return updates;
  });
  await submit.hover();
  await expect(submit).toHaveCSS("translate", "none");
  await submit.click();
  await expect(form.getByRole("alert")).toHaveCount(2);
  const email = page.locator("#email");
  await email.fill("bad@");
  await page.locator("#password").fill("Example password");
  await submit.click();
  await expect(email).toHaveAccessibleDescription(
    "Enter a valid email address.",
  );
  await expect(email).toBeFocused();
  expect(await messages.jsonValue()).toEqual([]);
  await email.fill("invalid@example.com");
  await submit.click();
  const busy = page.getByRole("button", { name: "Logging in..." });
  await expect(busy.locator("svg")).toHaveCSS("animation-name", "none");
  await expect(form.getByRole("alert")).toHaveText(
    "Incorrect email or password. Please try again.",
  );
  await expect(status).toBeEmpty();
  expect(await messages.jsonValue()).toEqual(["Logging in..."]);
  await email.fill("test@example.com");
  await expect(form.getByRole("alert")).toHaveCount(0);
  await submit.click();
  await expect(status).toContainText("Login preview completed");
  expect(await messages.jsonValue()).toEqual([
    "Logging in...",
    "Logging in...",
    "Login preview completed. Authentication is not connected yet.",
  ]);
  await email.clear();
  await expect(status).toBeEmpty();
});
