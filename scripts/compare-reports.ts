import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

function fixtures(dir: string) {
  const snapshot = new Map<string, { modified: number; contents?: string }>();
  for (const entry of readdirSync(dir, { recursive: true, withFileTypes: true })) {
    const file = join(entry.parentPath, entry.name);
    assert.ok(
      entry.isFile() || entry.isDirectory(),
      'Expected a regular example file or directory',
    );
    const modified = statSync(file).mtimeMs;
    snapshot.set(
      relative(dir, file),
      entry.isFile()
        ? { modified, contents: createHash('sha256').update(readFileSync(file)).digest('hex') }
        : { modified },
    );
  }
  return snapshot;
}

function cases(root: string) {
  const example = (name: string) => join(root, 'examples', name);
  const projects = ['typescript-project', 'vue-project', 'monorepo-project'];
  const upgrades = [
    ['api-change', '@demo/canvas'],
    ['entrypoint-upgrade', '@demo/colors/browser'],
    ['indirect-change', '@demo/jobs'],
  ] as const;
  return [
    ['doctor'],
    ['db', 'stats'],
    ['db', 'validate'],
    ['db', 'validate', join(root, 'data/advisories/v1.json')],
    ...projects.flatMap((name) => [
      ['inventory', example(name)],
      ['advisories', example(name)],
    ]),
    ...upgrades.flatMap(([name, pkg]) => {
      const dir = example(name);
      const declarations = [
        '--before',
        join(dir, 'before.d.ts'),
        '--after',
        join(dir, 'after.d.ts'),
      ];
      const mapped = [dir, '--package', pkg, ...declarations];
      return [
        ['usage', pkg, dir],
        ['breaking-changes', ...declarations],
        ['breaking-changes', ...mapped],
        ['migration', ...mapped, '--fail-on-review'],
      ];
    }),
    ['usage', '@demo/colors', example('entrypoint-upgrade'), '--symbol', 'mix'],
    ['usage', '@demo/colors/browser', example('entrypoint-upgrade'), '--symbol', 'mix'],
    ['impact', 'bridge.ts', example('api-change'), '--symbol', 'render'],
    ...['challenge', 'baseline', 'validation', 'incremental', 'framework'].map((mode) => [
      'benchmark',
      '--' + mode,
    ]),
  ];
}

/** Compare the workspace executable with the newly extracted kit. Both run
 * in a private, empty home. Only the known example inputs are scanned. */
export function compareReports(root: string, isolated: string, launcher: string) {
  const cwd = join(isolated, 'report checks');
  mkdirSync(cwd);
  const examples = join(root, 'examples');
  const before = fixtures(examples);
  let count = 0;
  for (const command of cases(root)) {
    for (const format of ['terminal', 'json', 'html']) {
      count++;
      const args = [...command, '--offline', '--no-progress', '--no-color', '--format', format];
      const label = args.join(' ');
      const run = (entry: string, name: string) => {
        const output = count % 2 ? join(cwd, name + '-' + count + '.' + format) : undefined;
        const result = spawnSync(
          process.execPath,
          [entry, ...args, ...(output ? ['--output', output] : [])],
          {
            cwd,
            env: { HOME: cwd, USERPROFILE: cwd, SystemRoot: process.env.SystemRoot, NO_COLOR: '1' },
            timeout: 60_000,
            maxBuffer: 16 * 1024 * 1024,
          },
        );
        if (result.error) throw result.error;
        assert.equal(
          result.status,
          command[0] === 'migration' ? 3 : 0,
          label + ' ' + result.stderr.toString(),
        );
        assert.equal(result.stderr.length, 0, label + ' emitted diagnostics on stderr');
        if (output)
          assert.equal(result.stdout.length, 0, label + ' wrote to both stdout and a file');
        return output ? readFileSync(output) : result.stdout;
      };
      const built = run(join(root, 'apps/cli/dist/bin.js'), 'workspace');
      const kit = run(launcher, 'offline');
      assert.ok(kit.equals(built), label + ' differs from workspace');
      const text = kit.toString('utf8');
      assert.ok(
        text.trim().length && !text.includes('\u001b'),
        label + ' expected nonempty, uncolored output',
      );
      if (format === 'json') JSON.parse(text);
      if (format === 'html') {
        assert.match(text, /<!doctype html>/i);
        assert.match(text, /default-src 'none'/);
        assert.doesNotMatch(text, /<(script|iframe|link|img)\b/i);
      }
    }
  }
  assert.deepEqual(fixtures(examples), before, 'An example changed during the comparison');
  console.log('Offline report comparison passed ·', count, 'identical outputs and exit codes');
}
