import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { it, expect } from 'vitest';
import { prepareConsumer } from './verify-consumer.ts';
import { compareReports } from './compare-reports.ts';

it.each([
  ['ERR_PNPM_NO_OFFLINE_META', false, /pnpm release:verify --prepare-metadata/],
  ['ERR_PNPM_NO_OFFLINE_META', true, /ERR_PNPM_NO_OFFLINE_META/],
  ['bad lockfile', false, /bad lockfile/],
] as const)(
  'explains %s with metadata preparation %s without retrying online',
  (issue, online, expected) => {
    const root = mkdtempSync(join(tmpdir(), 'reachscope-metadata-'));
    const commands: string[][] = [];
    try {
      writeFileSync(join(root, 'pnpm-lock.yaml'), "lockfileVersion: '9.0'\n");
      expect(() =>
        prepareConsumer(
          {
            root,
            stage: root,
            archives: {},
            workspace: { version: '0.0.0', packageManager: 'pnpm@12.31.0', devDependencies: {} },
            pnpm: (_cwd, ...args) => {
              commands.push(args);
              throw new Error(issue);
            },
          },
          online,
        ),
      ).toThrow(expected);
      expect(commands).toHaveLength(1);
      expect(commands[0]).toContain(online ? '--prefer-offline' : '--offline');
      expect(commands[0]).toContain('--ignore-scripts');
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);

it.each([
  [
    'different bytes',
    "import { writeFileSync } from 'node:fs'; writeFileSync(process.argv.at(-1), 'different');",
    /differs from workspace/,
  ],
  ['wrong status', 'process.exitCode = 1;', /doctor/],
  ['two output destinations', "process.stdout.write('unexpected text');", /both stdout and a file/],
] as const)('rejects a distribution with %s', (_name, source, message) => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const dir = mkdtempSync(join(tmpdir(), 'reachscope-report-control-'));
  try {
    const control = join(dir, 'control.mjs');
    writeFileSync(control, source);
    expect(() => compareReports(root, dir, control)).toThrow(message);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
