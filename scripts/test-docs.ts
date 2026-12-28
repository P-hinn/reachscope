import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Page } from 'playwright';
import { accessibility, fit } from './browser-checks.ts';

// Only serve known build outputs. No web server or network access is required.
const root = fileURLToPath(new URL('../apps/docs/dist/', import.meta.url));
const origin = 'https://docs.reachscope.invalid';
const files = new Map<string, string>();
for (const entry of readdirSync(root, { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const file = join(entry.parentPath, entry.name);
  files.set('/' + relative(root, file).split(sep).join('/'), file);
}
const pages = [...files.keys()].filter((path) => path.endsWith('.html')).sort();
const missing = '/missing-guide.html';
assert.ok(!files.has(missing) && files.has('/404.html') && files.has('/index.html'));

function target(url: URL) {
  return decodeURIComponent(url.pathname).replace(/\/$/, '/index.html');
}

const errors: string[] = [];
const violations = new Set<string>();
const anchors = new Map<string, Set<string>>();
const links = new Map<string, string>();
async function checkSearch(page: Page, theme: string) {
  await page.goto(origin + '/reference/cli.html');
  const search = page.getByRole('button', { name: /Search/i }).first();
  await search.press('Enter');
  const dialog = page.getByRole('dialog');
  const input = dialog.getByRole('searchbox');
  await input.fill('compareApi');
  const result = '/reference/semantic.html#programmatic-use';
  const link = dialog.getByRole('option', { name: /Programmatic use/ });
  await link.waitFor();
  const selected = dialog.getByRole('option', { selected: true });
  const active = async () => {
    const id = await selected.getAttribute('id');
    assert.ok(id);
    assert.equal(await input.getAttribute('aria-activedescendant'), id);
    return id;
  };
  const first = await active();
  await input.press('ArrowDown');
  assert.notEqual(await active(), first);
  await input.press('ArrowUp');
  assert.equal(await active(), first);
  // The implicit label comes from a title attribute. Check the names exposed
  // by Chromium itself, including when a Playwright snapshot omits the title.
  const session = await page.context().newCDPSession(page);
  const { nodes } = await session.send('Accessibility.getFullAXTree');
  await session.detach();
  for (const role of ['dialog', 'searchbox', 'listbox']) {
    const node = nodes.find((item) => item.role?.value === role);
    const name: unknown = node?.name?.value;
    assert.ok(typeof name === 'string' && name.trim(), 'Missing accessible name for ' + role);
  }
  await accessibility(page, 'Search results ' + theme, violations);
  await input.press('Escape');
  await dialog.waitFor({ state: 'detached' });
  await page.waitForFunction(() => document.activeElement?.matches('#local-search button'));

  const guide = 'a[href="/guide/start.html"]';
  await page.locator(guide).first().press('Control+k');
  await input.fill('qzjpxqzjnjvq');
  await dialog.getByText('No results for', { exact: false }).waitFor();
  assert.equal(await input.getAttribute('aria-activedescendant'), null);
  await input.press('Escape');
  await page.locator(guide + ':focus').waitFor();

  await search.click();
  await input.fill('compareApi');
  assert.equal(await link.getAttribute('href'), result);
  if (theme === 'light') await link.click();
  else await input.press('Enter');
  await page.waitForURL(origin + result);
  await page.locator('h2#programmatic-use').waitFor();
}

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ offline: true, serviceWorkers: 'block' });
  await context.route('**/*', async (route) => {
    const url = new URL(route.request().url());
    const path = target(url);
    const file = files.get(path === missing ? '/404.html' : path);
    if (url.origin !== origin || !file) {
      errors.push('Unexpected request ' + url.href);
      return route.abort();
    }
    return route.fulfill({ path: file });
  });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  for (const width of [320, 390, 1270]) {
    await page.setViewportSize({ width, height: 820 });
    for (const colorScheme of ['dark', 'light'] as const) {
      await page.emulateMedia({ colorScheme });
      for (const path of [...pages, missing]) {
        const label = [path, width, colorScheme].join(' ');
        await page.goto(origin + path);
        const heading = await page.locator('h1').innerText();
        assert.ok(heading.trim(), label);
        assert.equal(
          heading.includes('PAGE NOT FOUND'),
          path === '/404.html' || path === missing,
          label,
        );
        await fit(page, label);
        assert.equal(
          await page.locator('html.dark').count(),
          Number(colorScheme === 'dark'),
          label,
        );
        if ([320, 1270].includes(width) && path !== missing)
          await accessibility(page, label, violations);
        const { ids, hrefs } = await page.evaluate(() => ({
          ids: [...document.querySelectorAll('[id]')].map((node) => node.id),
          hrefs: [...document.links].map((link) => link.href),
        }));
        const unique = new Set(ids);
        assert.equal(unique.size, ids.length, 'Duplicate ID on ' + path);
        anchors.set(path, unique);
        for (const link of hrefs) links.set(link, path);
      }
      if (width === 1270) await checkSearch(page, colorScheme);
    }
  }
  for (const [link, from] of links) {
    const url = new URL(link);
    if (url.origin !== origin) continue;
    const path = target(url);
    // The fallback page's skip link points back to its own synthetic URL.
    const selfLink = from === missing && path === missing && url.hash;
    assert.ok(selfLink || files.has(path), from + ' links to missing file ' + link);
    if (url.hash)
      assert.ok(
        anchors.get(path)?.has(decodeURIComponent(url.hash.slice(1))),
        from + ' links to missing anchor ' + link,
      );
  }

  assert.deepEqual(errors, []);
  assert.deepEqual([...violations], []);
  console.log(
    'Offline docs passed · ' +
      pages.length +
      ' pages, fallback, 3 widths, both themes, local links, search and axe checks.',
  );
} finally {
  await browser.close();
}
