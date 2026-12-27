import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, afterEach, expect, it } from 'vitest';
import { inventorySchema } from '@reachscope/shared';
import { reportSchema } from '@reachscope/core';

const bin = fileURLToPath(new URL('../dist/bin.js', import.meta.url));
const example = fileURLToPath(new URL('../../../examples/typescript-project', import.meta.url));
let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'reachscope-cli-'));
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));
function cli(...args: string[]) {
  const result = spawnSync(process.execPath, [bin, ...args], {
    cwd: dir,
    env: { ...process.env, HOME: dir, USERPROFILE: dir, NO_COLOR: '1' },
    encoding: 'utf8',
    timeout: args.includes('--validation') ? 55000 : 20000,
  });
  if (result.error) throw result.error;
  return result;
}
function json(...args: string[]): unknown {
  const result = cli(...args, '--format', 'json');
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout);
}
it('has help, readable errors, offline configuration and an exclusive initializer', () => {
  expect(cli('--help').stdout).toContain('advisories');
  expect(cli('init').status).toBe(0);
  expect(cli('init').status).toBe(1);
  expect(json('doctor')).toMatchObject({ offline: true, records: 13 });
  const blocked = cli('db', 'update', '--osv', 'TEST-01');
  expect(blocked.status).toBe(1);
  expect(blocked.stderr).toContain('Offline mode');
  expect(cli('inventory', 'nonexistent').status).toBe(1);
  expect(cli('inventor').status).toBe(1);
});
it('does not execute project code, load plugins, install dependencies or mutate files', () => {
  const folder = join(dir, 'target');
  mkdirSync(folder);
  const script = "require('node:fs').writeFileSync('executed','yes'); require('absent').read();";
  writeFileSync(join(folder, 'main.js'), script);
  writeFileSync(join(folder, 'plugin.js'), script);
  writeFileSync(
    join(folder, 'package.json'),
    JSON.stringify({ scripts: { postinstall: 'node main.js' }, dependencies: { absent: '1.0.0' } }),
  );
  writeFileSync(
    join(folder, 'tsconfig.json'),
    JSON.stringify({ compilerOptions: { plugins: [{ name: './plugin.js' }] } }),
  );
  const before = readdirSync(folder);
  const result = cli('inventory', 'target', '--offline', '--debug', '--format', 'json');
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).toContain('[debug]');
  expect(
    inventorySchema.parse(JSON.parse(result.stdout)).entries.some((e) => e.symbol === 'read'),
  ).toBe(true);
  expect(readdirSync(folder)).toEqual(before);
  expect(readFileSync(join(folder, 'main.js'), 'utf8')).toBe(script);
  expect(readdirSync(dir)).toEqual(['target']);
});
it('supports explicit config, output and CI exit status for skipped evidence', () => {
  writeFileSync(join(dir, 'bad.ts'), "import './missing'");
  writeFileSync(
    join(dir, 'settings.json'),
    JSON.stringify({ schemaVersion: 1, exclude: ['bad.ts'], format: 'json' }),
  );
  expect(
    inventorySchema.parse(JSON.parse(cli('inventory', '.', '--config', 'settings.json').stdout))
      .files,
  ).toEqual([]);
  const r = cli(
    'inventory',
    '.',
    '--output',
    'scan.json',
    '--format',
    'json',
    '--fail-on-diagnostics',
  );
  expect(r.status, r.stderr).toBe(2);
  expect(r.stdout).toBe('');
  expect(existsSync(join(dir, 'scan.json'))).toBe(true);
  expect(cli('inventory', '.', '--output', 'scan.json').status).toBe(1);
});
it('runs database update, validation, history, stats, export and a deterministic rebuild', () => {
  const db = ['--database', 'temp.sqlite'];
  expect(json('db', 'update', ...db)).toMatchObject({ inserted: 13, duplicates: 0 });
  expect(json('db', 'update', ...db)).toMatchObject({ inserted: 0, duplicates: 13 });
  expect(json('db', 'validate', ...db)).toMatchObject({ valid: true, records: 13 });
  expect(json('db', 'stats', ...db)).toMatchObject({ advisories: 4, packages: 11 });
  expect(json('db', 'history', 'GHSA-xvch-5gv4-984h', ...db)).toHaveLength(1);
  const result = cli('db', 'export', ...db, '-o', 'records.json');
  expect(result.status, result.stderr).toBe(0);
  expect(json('db', 'build', 'records.json', '--database', 'rebuild.sqlite')).toMatchObject({
    records: 13,
  });
  expect(
    readFileSync(join(dir, 'temp.sqlite')).equals(readFileSync(join(dir, 'rebuild.sqlite'))),
  ).toBe(true);
});
it('keeps absent and unknown function evidence visible in the sample report', () => {
  const result = reportSchema.parse(json('advisories', example));
  expect(result.database.source).toBe('BUNDLED_SAMPLE');
  expect(result.advisories).toHaveLength(4);
  expect(result.advisories.every((a) => a.functionEvidence === 'UNKNOWN')).toBe(true);
  expect(cli('advisories', example).stdout).toContain('Function metadata  UNKNOWN');
});
it('matches only explicit function metadata, preserving unrelated functions and input failures', () => {
  const advisory = {
    id: 'DEMO-1',
    affected: [
      {
        package: { name: 'demo', ecosystem: 'npm' },
        ecosystem_specific: { functions: ['go', 'wait', 'never'] },
      },
    ],
  };
  writeFileSync(join(dir, 'osv.json'), JSON.stringify(advisory));
  writeFileSync(join(dir, 'app.ts'), "import {go,wait} from 'demo'; go(); items.map(wait);");
  const db = ['--database', 'test.db'];
  expect(json('db', 'update', 'osv.json', ...db)).toMatchObject({ inserted: 1 });
  const report = reportSchema.parse(json('advisories', '.', ...db));
  expect(report.advisories[0]?.functionEvidence).toMatchObject([
    { symbol: 'go', state: 'STATIC_CALL_OBSERVED' },
    { symbol: 'wait', state: 'REFERENCED' },
    { symbol: 'never', state: 'NOT_OBSERVED' },
  ]);
  writeFileSync(join(dir, 'osv.json'), '{bad');
  expect(cli('db', 'update', 'osv.json', ...db).status).toBe(1);
  expect(json('db', 'stats', ...db)).toMatchObject({ records: 1 });
});

it('replays the archived challenge through the installed command interface', () => {
  const result = json('benchmark', '--challenge', '--baseline');
  expect(result).toEqual(
    JSON.parse(
      readFileSync(
        new URL('../../../research/results/v1/challenge-initial.json', import.meta.url),
        'utf8',
      ),
    ),
  );
  expect(cli('benchmark').stdout).toContain('Synthetic results only');
});
it('writes script-free HTML with explicit dataset and evidence boundaries', () => {
  const r = cli('advisories', example, '--format', 'html');
  expect(r.status, r.stderr).toBe(0);
  expect(r.stdout).toContain('<!doctype html>');
  expect(r.stdout).toContain('BUNDLED_SAMPLE');
  expect(r.stdout).toContain('Function metadata · UNKNOWN');
  expect(r.stdout).not.toContain('<script');
  expect(cli('inventory', example, '--format', 'html').stdout).toContain('Reason and limits');
  expect(cli('benchmark', '--format', 'html').stdout).toContain('Case-level decisions');
});
it('keeps unassigned and partially described records visible in all report formats', () => {
  const source = [
    { id: 'INCOMPLETE-1', affected: [{ package: { ecosystem: 'npm' } }] },
    {
      id: 'PARTIAL-2',
      affected: [
        {
          package: { ecosystem: 'npm', name: 'ink' },
          ecosystem_specific: { functions: ['paint'] },
        },
        { package: { ecosystem: 'npm', name: 'ink' }, versions: ['2.0.0'] },
      ],
    },
    { id: 'ELSE-3', affected: [{ package: { ecosystem: 'npm', name: 'unused' } }] },
  ];
  writeFileSync(join(dir, 'source.json'), JSON.stringify(source));
  writeFileSync(join(dir, 'main.ts'), "import {paint} from 'ink'; paint();");
  const db = ['--database', 'data.sqlite'];
  expect(json('db', 'update', 'source.json', ...db)).toMatchObject({
    records: 3,
    partial: 1,
    unassigned: 1,
  });
  const result = reportSchema.parse(json('advisories', '.', ...db));
  expect(result.database.records).toBe(3);
  expect(result.advisories.map((row) => row.advisory.advisoryId)).toEqual([
    'INCOMPLETE-1',
    'PARTIAL-2',
  ]);
  for (const format of ['terminal', 'html']) {
    const report = cli('advisories', '.', ...db, '--format', format);
    expect(report.status).toBe(0);
    expect(report.stdout).toContain('INCOMPLETE-1');
    expect(report.stdout).toContain('PARTIAL-2');
    expect(report.stdout).toContain('Block 2 · Function metadata UNKNOWN');
  }
});

it('reviews local declarations and source consumers in all formats', () => {
  writeFileSync(join(dir, 'old.d.ts'), 'export function paint(x:string):void;');
  writeFileSync(join(dir, 'new.d.ts'), 'export {};');
  writeFileSync(join(dir, 'api.ts'), "export {paint} from 'ink';");
  writeFileSync(join(dir, 'main.ts'), "import {paint} from './api';paint('x');");
  const args = ['--package', 'ink', '--before', 'old.d.ts', '--after', 'new.d.ts'];
  expect(json('usage', 'ink')).toMatchObject({
    sites: expect.arrayContaining([expect.objectContaining({ state: 'STATIC_CALL_OBSERVED' })]),
  });
  expect(json('migration', ...args)).toMatchObject({
    tasks: [expect.objectContaining({ code: 'REMOVED_EXPORT' })],
  });
  expect(cli('breaking-changes', ...args, '--format', 'html').stdout).toContain('main.ts:1');
  expect(cli('impact', 'api.ts', '--symbol', 'paint').stdout).toContain('main.ts');
  expect(cli('benchmark', '--baseline', '--validation').status).toBe(1);
});
it('separates the later transfer sample from inspected validation families', () => {
  const result = cli('benchmark', '--validation', '--format', 'html');
  expect(result.status, result.stderr).toBe(0);
  expect(result.stdout).toContain('D · transfer');
  expect(result.stdout).toContain('400/400 incremental reports identical');
  expect(result.stdout).not.toContain('<script');
}, 60000);
it('escapes declaration text and never overwrites an existing report', () => {
  writeFileSync(join(dir, 'old.d.ts'), "export type Title='<script>alert(1)</script>';");
  writeFileSync(join(dir, 'new.d.ts'), 'export {};');
  const args = [
    'breaking-changes',
    '--before',
    'old.d.ts',
    '--after',
    'new.d.ts',
    '--format',
    'html',
    '--output',
    'report.html',
  ];
  expect(cli(...args).status).toBe(0);
  expect(readFileSync(join(dir, 'report.html'), 'utf8')).toContain('&lt;script&gt;');
  expect(cli(...args).status).toBe(1);
});
