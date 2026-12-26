import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright';
import axe from 'axe-core';

const destination = new URL('../artifacts/explorer-check/', import.meta.url);
mkdirSync(destination, { recursive: true });
const file = new URL('standalone.html', destination);
const local = fileURLToPath(destination);
function cli(...args: string[]): unknown {
  const bin = fileURLToPath(new URL('../apps/cli/dist/bin.js', import.meta.url));
  const value = execFileSync(process.execPath, [bin, '--offline', '--format', 'json', ...args], {
    encoding: 'utf8',
    cwd: local,
    env: { ...process.env, HOME: local, USERPROFILE: local },
  });
  return JSON.parse(value);
}
copyFileSync(new URL('../apps/explorer/dist/index.html', import.meta.url), file);
const browser = await chromium.launch();
const errors: string[] = [];
const external: string[] = [];
const violations = new Set<string>();
const screens = [
  'dashboard',
  'advisories',
  'packages',
  'package/lodash',
  'inventory',
  'coverage',
  'quality',
  'benchmarks',
  'research',
];
function monitor(page: Page) {
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text().slice(0, 200));
  });
  page.on('request', (req) => {
    if (!/^(file|data|blob):/.test(req.url())) external.push(req.url());
  });
  page.setDefaultTimeout(5000);
}
async function accessibility(page: Page, name: string) {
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
async function fit(page: Page, route: string) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  assert.ok(overflow <= 1, route + ' overflows viewport by ' + overflow + 'px');
}
async function visit(page: Page, route: string) {
  await page.goto(file.href + '#' + route);
  await page.locator('main h1').waitFor();
  await page.waitForFunction((path) => location.hash === '#' + path, route);
  await page.evaluate(() => document.fonts.ready);
  await fit(page, route);
}
try {
  const page = await browser.newPage({ offline: true, viewport: { width: 1366, height: 900 } });
  monitor(page);
  await visit(page, 'dashboard');
  await page.evaluate(axe.source);
  await accessibility(page, 'dark dashboard');
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await accessibility(page, 'light dashboard');
  await page.getByLabel('Project', { exact: true }).selectOption({ label: 'TypeScript example' });
  await page.getByText('Static API usage and advisory context for TypeScript example.').waitFor();
  await page.getByLabel('Package activity').selectOption('calls');
  await page.locator('.chart-row').first().click();
  await page.locator('h1', { hasText: 'lodash' }).waitFor();
  await page.keyboard.press('Control+k');
  await page.getByLabel('Find a view, package, advisory or API').fill('GHSA-xvch');
  await page.getByLabel('Find a view, package, advisory or API').press('Enter');
  await page.locator('.inspector').waitFor();
  await page.locator('.inspector summary', { hasText: 'Field provenance' }).click();
  await page.locator('.origin').first().waitFor();
  await page.keyboard.press('Escape');
  await page.locator('.inspector').waitFor({ state: 'detached' });
  for (const route of screens.slice(1)) {
    await visit(page, route);
    await page.evaluate(axe.source);
    await accessibility(page, route);
  }
  await visit(page, 'benchmarks');
  await page.getByLabel('Benchmark suite').selectOption({ label: 'Challenge · Initial' });
  await page.getByLabel('Case filter').selectOption('errors');
  await page.getByLabel('Search cases').fill('EXT-015');
  await page.locator('button', { hasText: 'EXT-015' }).click();
  await page.locator('.case-detail').waitFor();
  const upload = async (data: unknown) =>
    page.locator('input[type=file]').setInputFiles({
      name: 'local.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(data)),
    });
  await upload({ invalid: true });
  await page.getByRole('status').filter({ hasText: 'Could not open' }).waitFor();
  const inventory = {
    schemaVersion: 1,
    files: ['x.ts'],
    entries: [
      {
        file: 'x.ts',
        line: 1,
        column: 1,
        packageName: 'custom',
        symbol: '<img src=x onerror=alert()>',
        state: 'IMPORTED',
        kind: 'import',
        method: 'typescript-checker',
        confidence: 'HIGH',
        reason: 'Fixture',
        limitations: [],
      },
    ],
    diagnostics: [],
  };
  await upload(inventory);
  await page.getByText('<img src=x onerror=alert()>', { exact: false }).first().waitFor();
  assert.equal(await page.locator('img').count(), 0);
  await page.getByLabel('Usage state').selectOption('UNKNOWN');
  await page.getByText('No matching observations').waitFor();
  await upload(cli('db', 'export'));
  await page.getByLabel('Search advisories').fill('micromatch');
  assert.equal(await page.locator('tbody tr').count(), 1);
  const example = (folder: string) =>
    fileURLToPath(new URL('../examples/' + folder, import.meta.url));
  await upload(cli('advisories', example('typescript-project')));
  await page.locator('h1', { hasText: 'Dashboard' }).waitFor();
  await visit(page, 'advisories');
  await page.getByLabel('Search advisories').waitFor();
  assert.equal(await page.locator('tbody tr').count(), 4);
  await page.locator('tbody button').first().click();
  await page.getByText('No explicit function names are available to compare.').waitFor();
  await page.keyboard.press('Escape');
  await upload(cli('inventory', example('vue-project')));
  await page.getByLabel('Search inventory').fill('capitalize');
  await page.locator('tbody button').first().waitFor();
  await visit(page, 'advisories');
  assert.equal(await page.locator('tbody tr').count(), 0);
  await upload(cli('benchmark', '--challenge'));
  await page.getByLabel('Benchmark suite').waitFor();
  assert.equal(await page.getByLabel('Benchmark suite').inputValue(), '4');
  await page.reload();
  assert.equal(await page.getByLabel('Project', { exact: true }).locator('option').count(), 3);
  await page.close();

  for (const width of [320, 390, 768, 1024]) {
    const mobile = await browser.newPage({ offline: true, viewport: { width, height: 820 } });
    monitor(mobile);
    for (const route of screens) await visit(mobile, route);
    if (width === 390) {
      await mobile.getByLabel('Open navigation').click();
      await mobile.getByRole('link', { name: 'API inventory' }).click();
      await mobile.getByLabel('Search inventory').waitFor();
      await mobile.getByLabel('Search inventory').fill('capitalize');
      await mobile.locator('tbody button').first().click();
      await mobile.getByText('Known limitations').waitFor();
      await fit(mobile, 'mobile inspector');
    }
    await mobile.close();
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  assert.deepEqual([...violations], []);
  console.log(
    'Offline explorer passed: 9 routes, 5 viewport widths, both themes, local imports, keyboard navigation and axe WCAG checks.',
  );
} finally {
  await browser.close();
}
