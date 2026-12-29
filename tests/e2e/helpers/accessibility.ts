import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

export async function scan(page: Page, state: string) {
  await page.evaluate(() => document.fonts.ready.then(() => true));
  const result = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
    .analyze();
  const violations = result.violations.map(({ id, nodes }) => ({
    id,
    nodes: nodes.map(({ target, failureSummary }) => ({
      target,
      failureSummary,
    })),
  }));
  expect.soft(violations, state).toEqual([]);
}
