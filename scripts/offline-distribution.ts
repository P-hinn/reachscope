import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  cpSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from '../packages/shared/dist/index.js';
import { archiveDirectory } from './portable-archive.ts';
import { compareReports } from './compare-reports.ts';
import { reportSchema } from '../packages/core/dist/index.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const details = z.object({
  name: z.string(),
  version: z.string(),
  license: z.string(),
  bin: z.union([z.string(), z.record(z.string(), z.string())]).optional(),
});

/** Bundle only the locked production tree. No registry cache, native add-ons or package-manager links. */
export async function offlineDistribution(
  stage: string,
  version: string,
  archives: string[],
  pnpm: (cwd: string, ...args: string[]) => string,
  compare = false,
) {
  const install = join(stage, 'production');
  const label = 'reachscope-' + version;
  const destination = join(stage, label);
  const modules = join(destination, 'node_modules');
  mkdirSync(install);
  mkdirSync(modules, { recursive: true });
  for (const name of [...archives, 'package.json', 'pnpm-workspace.yaml', 'pnpm-lock.yaml'])
    copyFileSync(join(stage, name), join(install, name));
  pnpm(
    install,
    'install',
    '--config.node-linker=hoisted',
    '--prod',
    '--offline',
    '--ignore-scripts',
    '--frozen-lockfile',
  );
  const from = join(install, 'node_modules');
  for (const name of readdirSync(from).filter((n) => !n.startsWith('.'))) {
    cpSync(join(from, name), join(modules, name), {
      recursive: true,
      verbatimSymlinks: true,
      filter: (path) => basename(path) !== '.bin',
    });
  }
  for (const entry of readdirSync(modules, { recursive: true, withFileTypes: true })) {
    assert.ok(
      !entry.isSymbolicLink() &&
        !/\.(node|so|dll|dylib|exe)$/i.test(entry.name) &&
        entry.name !== '.npmrc',
      'Non-portable dependency file: ' + entry.name,
    );
  }
  const packages: string[] = [];
  const binaries = new Set<string>();
  function describe(dir: string) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const path = join(dir, entry.name);
      if (entry.name.startsWith('@')) {
        describe(path);
        continue;
      }
      const { name, version, license, bin } = details.parse(
        JSON.parse(readFileSync(join(path, 'package.json'), 'utf8')),
      );
      for (const value of typeof bin === 'string' ? [bin] : Object.values(bin ?? {})) {
        const target = join(path, value);
        const child = relative(path, target).replaceAll('\\', '/');
        assert.ok(
          !isAbsolute(value) && child && child !== '..' && !child.startsWith('../'),
          'Invalid bin path for ' + name,
        );
        binaries.add(relative(destination, target).replaceAll('\\', '/'));
      }
      const files = readdirSync(path);
      const notices = files.filter((file) => /licen[sc]e|notice|copyright/i.test(file)).sort();
      assert.ok(notices.length, 'No license included for ' + name);
      packages.push('- ' + name + ' ' + version + ' · ' + license + ' · ' + notices.join(', '));
      if (files.includes('node_modules')) describe(join(path, 'node_modules'));
    }
  }
  describe(modules);
  const save = (name: string, content: string) => writeFileSync(join(destination, name), content);
  save(
    'PACKAGES.md',
    '# Included packages\n\nLicense and notice files are retained in each package directory under node_modules.\n\n' +
      packages.sort().join('\n') +
      '\n',
  );
  save(
    'reachscope.mjs',
    "#!/usr/bin/env node\nimport './node_modules/@reachscope/cli/dist/bin.js';\n",
  );
  for (const [target, source] of [
    ['LICENSE', 'LICENSE'],
    ['DATA-LICENSE.md', 'data/README.md'],
    ['README.md', 'documentation/release/OFFLINE.md'],
    ['explorer.html', 'apps/explorer/dist/index.html'],
  ] as const)
    copyFileSync(join(root, source), join(destination, target));
  const file = await archiveDirectory(stage, label, binaries);
  const filename = basename(file);
  const isolated = mkdtempSync(join(tmpdir(), 'reachscope-offline-'));
  try {
    execFileSync('tar', ['-xzf', file, '-C', isolated]);
    const cwd = join(isolated, label);
    const run = (...args: string[]) =>
      execFileSync(process.execPath, ['reachscope.mjs', '--offline', ...args], {
        cwd,
        encoding: 'utf8',
        timeout: 30_000,
        env: {
          HOME: isolated,
          USERPROFILE: isolated,
          SystemRoot: process.env.SystemRoot,
          NO_COLOR: '1',
        },
      });
    assert.equal(run('--version').trim(), version);
    const report = reportSchema.parse(
      JSON.parse(run('advisories', join(root, 'examples/vue-project'), '--format', 'json')),
    );
    assert.equal(report.database.source, 'BUNDLED_SAMPLE');
    assert.ok(
      report.inventory.entries.some(
        (entry) => entry.method === 'vue-template' && entry.state === 'STATIC_CALL_OBSERVED',
      ),
    );
    assert.deepEqual(
      JSON.parse(run('benchmark', '--challenge', '--format', 'json')),
      JSON.parse(readFileSync(join(root, 'research/results/v1/challenge.json'), 'utf8')),
    );
    console.log('Extracted offline bundle passed with Node alone ·', packages.length, 'packages');
    if (compare) compareReports(root, isolated, join(cwd, 'reachscope.mjs'));
  } finally {
    rmSync(isolated, { recursive: true, force: true });
  }
  return { filename, file };
}
