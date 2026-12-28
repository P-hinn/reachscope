import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, isAbsolute, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from '../packages/shared/dist/index.js';
import { offlineDistribution } from './offline-distribution.ts';
import { prepareConsumer, verifyConsumer } from './verify-consumer.ts';

const root = fileURLToPath(new URL('../', import.meta.url));
const json = (file: string): unknown => JSON.parse(readFileSync(join(root, file), 'utf8'));
const workspace = z
  .object({
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    packageManager: z.string(),
    devDependencies: z.record(z.string(), z.string()),
  })
  .parse(json('package.json'));
const packSchema = z.object({
  name: z.string(),
  version: z.string(),
  filename: z.string(),
  files: z.array(z.object({ path: z.string() })),
  manifest: z.object({
    license: z.literal('Apache-2.0'),
    exports: z.record(z.string(), z.object({ types: z.string(), import: z.string() })),
    dependencies: z.record(z.string(), z.string()),
    repository: z.object({ directory: z.string() }),
  }),
});
const directories = [
  ...readdirSync(join(root, 'packages'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.'))
    .map((entry) => 'packages/' + entry.name)
    .sort(),
  'apps/cli',
];
const manager = z.string().min(1).parse(process.env.npm_execpath);
function runPnpm(cwd: string, ...args: string[]) {
  const script = /\.[cm]?js$/i.test(manager);
  return execFileSync(script ? process.execPath : manager, script ? [manager, ...args] : args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 8 * 1024 * 1024,
    timeout: 120_000,
  });
}

// On Windows the checkout and the isolated consumer can live on different drives.
// Resolve the workspace store once so offline installs use the downloaded packages.
const store = runPnpm(root, 'store', 'path', '--silent').trim();
assert.ok(isAbsolute(store) && !/[\r\n]/.test(store), 'Expected one absolute pnpm store path');
function pnpm(cwd: string, ...args: string[]) {
  if (args[0] === 'install') args.push('--store-dir', store);
  return runPnpm(cwd, ...args);
}

const stage = mkdtempSync(join(tmpdir(), 'reachscope-release-'));
const destination = join(root, 'artifacts/release', workspace.version);
const archives: Record<string, string> = {};
try {
  assert.equal('pnpm@' + pnpm(root, '--version').trim(), workspace.packageManager);
  for (const directory of directories) {
    const raw = pnpm(join(root, directory), 'pack', '--pack-destination', stage, '--json');
    const info = packSchema.parse(JSON.parse(raw));
    assert.equal(info.name, '@reachscope/' + basename(directory));
    assert.equal(info.version, workspace.version);
    assert.equal(info.manifest.repository.directory, directory);
    for (const [name, version] of Object.entries(info.manifest.dependencies)) {
      if (name.startsWith('@reachscope/')) assert.equal(version, workspace.version);
      assert.match(version, /^\d+\.\d+\.\d+$/, 'Expected an exact registry version for ' + name);
    }
    const files = new Set(info.files.map((f) => f.path));
    const expected = new Set(['package.json', 'README.md', 'LICENSE']);
    for (const path of readdirSync(join(root, directory, 'src'), {
      recursive: true,
      encoding: 'utf8',
    })) {
      const file = path.replaceAll('\\', '/');
      if (!file.endsWith('.ts')) continue;
      const base = 'dist/' + file.slice(0, -3);
      expected.add(base + '.js');
      expected.add(base + '.d.ts');
    }
    if (directory === 'apps/cli') {
      expected.add('dist/sample.json');
      expected.add('dist/DATA-LICENSE.md');
    }
    if (directory === 'packages/benchmark') {
      expected.add('dist/cases.json');
      expected.add('dist/challenge.json');
    }
    assert.deepEqual(
      files,
      expected,
      'Unexpected contents in ' + info.name + '. Check for stale build files.',
    );
    for (const entry of Object.values(info.manifest.exports)) {
      for (const path of [entry.import, entry.types])
        assert.ok(files.has(path.slice(2)), 'Missing ' + path);
    }
    archives[info.name] = basename(info.filename);
    console.log('Checked', info.name, '·', files.size, 'files');
  }
  prepareConsumer(
    { root, stage, archives, workspace, pnpm },
    process.argv.includes('--prepare-metadata'),
  );
  if (process.argv.includes('--verify')) {
    verifyConsumer({ root, stage, archives, workspace, pnpm });
  }
  mkdirSync(destination, { recursive: true });
  const outputs = new Map(Object.values(archives).map((name) => [name, join(stage, name)]));
  for (const name of ['package.json', 'pnpm-lock.yaml', 'pnpm-workspace.yaml'])
    outputs.set(name, join(stage, name));
  const portable = await offlineDistribution(
    stage,
    workspace.version,
    Object.values(archives),
    pnpm,
    process.argv.includes('--compare-reports'),
  );
  outputs.set(portable.filename, portable.file);
  outputs.set('README.md', join(root, 'documentation/release/INSTALL.md'));
  outputs.set('reachscope-explorer.html', join(root, 'apps/explorer/dist/index.html'));
  outputs.set('LICENSE', join(root, 'LICENSE'));
  outputs.set('DATA-LICENSE.md', join(root, 'data/README.md'));
  const checksums = [];
  for (const [file, source] of outputs) {
    const hash = createHash('sha256').update(readFileSync(source)).digest('hex');
    copyFileSync(source, join(destination, file));
    checksums.push(hash + '  ' + file);
  }
  writeFileSync(join(destination, 'SHA256SUMS'), checksums.join('\n') + '\n');
  console.log('Local distribution:', destination);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
