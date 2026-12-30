import { expect, type Page } from "@playwright/test";

export const viewports = [
  [320, 568],
  [360, 800],
  [373, 667],
  [374, 667],
  [375, 667],
  [390, 844],
  [430, 932],
  [768, 1024],
  [1023, 768],
  [1024, 768],
  [1280, 720],
  [1440, 900],
  [1920, 1080],
] as const;

export async function checkLayout(page: Page) {
  const problems = await page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const failures: string[] = [];
    if (document.documentElement.scrollWidth > width)
      failures.push("horizontal page overflow");
    const controls = document.querySelectorAll<HTMLElement>(
      "main input,main button, main a, main h1, main [role=alert]",
    );
    for (const element of controls) {
      const rect = element.getBoundingClientRect();
      const name =
        element.id || element.getAttribute("aria-label") || element.tagName;
      // Visible overflow alone cannot detect enlarged lines colliding inside a heading.
      if (element.matches("h1")) {
        const style = getComputedStyle(element);
        if (parseFloat(style.lineHeight) < parseFloat(style.fontSize))
          failures.push("heading line height smaller than its text");
      }
      if (rect.left < -1 || rect.right > width + 1 || rect.height === 0)
        failures.push(name + " outside viewport");
      if (
        element.matches("button,h1,[role=alert]") &&
        (element.scrollWidth > element.clientWidth + 1 ||
          (getComputedStyle(element).overflowY !== "visible" &&
            element.scrollHeight > element.clientHeight + 1))
      )
        failures.push(name + " clipped");
      if (element.matches("button[aria-controls]")) {
        const field = document.getElementById(
          element.getAttribute("aria-controls")!,
        )!;
        const input = field.getBoundingClientRect();
        if (
          rect.right > input.right + 1 ||
          rect.top < input.top - 1 ||
          rect.bottom > input.bottom + 1 ||
          parseFloat(getComputedStyle(field).paddingRight) < rect.width
        )
          failures.push(name + " misaligned");
      }
    }
    const fields = Array.from(
      document.querySelectorAll("fieldset > *"),
      (element) => element.getBoundingClientRect(),
    );
    if (
      fields.some((field, i) => i > 0 && field.top < fields[i - 1].bottom - 1)
    )
      failures.push("overlapping fields");
    return failures;
  });
  expect(problems).toEqual([]);
}
