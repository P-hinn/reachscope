import assert from 'node:assert/strict';
import axe from 'axe-core';
import type { Page } from 'playwright';

export async function accessibility(page: Page, name: string, violations: Set<string>) {
  await page.evaluate(axe.source);
  const issues = await page.evaluate(async () => {
    const api = (window as Window & typeof globalThis & { axe: typeof axe }).axe;
    const result = await api.run(document, {
      runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] },
    });
    return result.violations.map(
      (v) =>
        v.id +
        ' ' +
        v.nodes
          .slice(0, 2)
          .map((n) => n.target + ' ' + n.failureSummary)
          .join(' | '),
    );
  });
  for (const issue of issues) violations.add(name + ' ' + issue);
}
export async function fit(page: Page, route: string) {
  await page.evaluate(() => document.fonts.ready);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  assert.ok(overflow <= 1, route + ' overflows viewport by ' + overflow + 'px');
}
