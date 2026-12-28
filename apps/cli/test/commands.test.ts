import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import {
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { inventorySchema } from '@reachscope/shared';
import { reportSchema } from '@reachscope/core';
import { createCli } from '../src/index.js';

const bin = fileURLToPath(new URL('../dist/bin.js', import.meta.url));
const cliModule = new URL('../dist/index.js', import.meta.url).href;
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
    timeout: args[0] === 'benchmark' ? 55000 : 20000,
  });
  if (result.error) throw result.error;
  return result;
}
it('cleans control codes in parser errors and debug messages', () => {
  const raw = 'invalid\u001b[33m-setting';
  for (const result of [
    cli('doctor', '--config', raw, '--debug'),
    cli('inventory', '.', '--format', raw),
  ]) {
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('invalid-setting');
    expect(result.stderr).not.toContain('\u001b');
    expect(result.stdout).toBe('');
  }
});
it.skipIf(process.platform === 'win32')(
  'returns an I/O failure when the reader closes its pipe',
  async () => {
    const child = spawn(process.execPath, [bin, 'db', 'export', '--offline'], {
      cwd: dir,
      env: { ...process.env, HOME: dir, USERPROFILE: dir },
      timeout: 20000,
    });
    let errors = '';
    child.stderr.setEncoding('utf8').on('data', (s: string) => {
      errors += s;
    });
    child.stdout.destroy();
    const [code] = await once(child, 'close');
    expect(code).toBe(1);
    expect(errors).toContain('reachscope: stdout');
    expect(errors).not.toContain("Unhandled 'error'");
  },
);
it('keeps compiler loading out of help, version and database-only commands', () => {
  const probe = `
    import { registerHooks } from 'node:module';
    import { pathToFileURL } from 'node:url';
    registerHooks({ resolve(specifier, context, next) {
      if (['typescript', '@vue/compiler-sfc', '@reachscope/benchmark'].includes(specifier))
        throw new Error('Unnecessary compiler dependency: ' + specifier);
      return next(specifier, context);
    } });
    await import(pathToFileURL(process.argv[1]));
  `;
  for (const args of [['--version'], ['usage', '--help'], ['doctor'], ['db', 'stats']]) {
    const result = spawnSync(
      process.execPath,
      ['--input-type=module', '-e', probe, '--', bin, ...args],
      {
        cwd: dir,
        env: { ...process.env, HOME: dir, USERPROFILE: dir },
        encoding: 'utf8',
        timeout: 20000,
      },
    );
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout.trim()).toBeTruthy();
  }
});
it('keeps synchronous embedded parsing for existing analyzer actions', () => {
  writeFileSync(join(dir, 'app.ts'), "import { paint } from 'canvas'; paint();");
  const probe = `
    import { createCli } from ${JSON.stringify(cliModule)};
    import { existsSync } from 'node:fs';
    for (const args of [['inventory','.'],['usage','canvas','.']]) {
      const output = args[0] + '.json';
      createCli().parse([...args, '--format','json','-o',output], { from: 'user' });
      if (!existsSync(output)) throw new Error('Result not ready for ' + args[0]);
    }
  `;
  const result = spawnSync(process.execPath, ['--input-type=module', '-e', probe], {
    cwd: dir,
    env: { ...process.env, HOME: dir, USERPROFILE: dir },
    encoding: 'utf8',
    timeout: 20000,
  });
  expect(result.status, result.stderr).toBe(0);
  for (const output of ['inventory.json', 'usage.json'])
    expect(readFileSync(join(dir, output), 'utf8')).toContain('STATIC_CALL_OBSERVED');
});
function json(...args: string[]): unknown {
  const result = cli(...args, '--format', 'json');
  expect(result.status, result.stderr).toBe(0);
  return JSON.parse(result.stdout);
}
it('lists every command and explicit long option in the CLI guide', () => {
  const guide = readFileSync(new URL('../../docs/reference/cli.md', import.meta.url), 'utf8');
  const options = new Set(guide.match(/--[a-z-]+/g));
  const missing = new Set<string>();
  const check = (command: ReturnType<typeof createCli>, path: string) => {
    if (!guide.includes(path)) missing.add(path);
    for (const option of command.options)
      if (option.long && !options.has(option.long)) missing.add(option.long);
    for (const child of command.commands) check(child, path + ' ' + child.name());
  };
  check(createCli(), 'reachscope');
  expect([...missing]).toEqual([]);
});
it.each(['build', 'update'])(
  'limits db %s lookups to an explicit online OSV ID',
  async (command) => {
    const config = join(dir, 'config.json');
    const input = join(dir, 'input.json');
    const source = 'https://publisher.invalid/local-record';
    writeFileSync(config, JSON.stringify({ schemaVersion: 1, offline: false }));
    writeFileSync(input, JSON.stringify({ id: 'TEST-LOCAL' }));
    const lookup = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ id: 'TEST-REMOTE' }));
    vi.stubGlobal('fetch', lookup);
    const run = (name: string, ...args: string[]) =>
      createCli().parseAsync(
        [
          'db',
          command,
          ...args,
          '--config',
          config,
          '--database',
          join(dir, name + '.db'),
          '--output',
          join(dir, name + '.json'),
          '--source',
          source,
          '--license',
          'fixture',
          '--attribution',
          'ReachScope tests',
        ],
        { from: 'user' },
      );
    try {
      await expect(run('blocked', '--osv', 'TEST-REMOTE', '--offline')).rejects.toThrow(
        'Offline mode',
      );
      await expect(run('mixed', input, '--osv', 'TEST-REMOTE')).rejects.toThrow(
        'Choose a local file',
      );
      await run('local', input);
      expect(lookup).not.toHaveBeenCalled();
      await run('remote', '--osv', 'TEST-REMOTE');
      const url = 'https://api.osv.dev/v1/vulns/TEST-REMOTE';
      expect(lookup).toHaveBeenCalledExactlyOnceWith(url, {
        redirect: 'error',
        signal: expect.any(AbortSignal),
      });
      for (const [file, origin] of [
        ['local.db', source],
        ['remote.db', url],
      ] as const) {
        expect(json('db', 'export', '--offline', '--database', file)).toMatchObject([
          {
            license: 'fixture',
            attribution: 'ReachScope tests',
            provenance: { '/advisoryId': { source: origin } },
          },
        ]);
      }
      expect(readdirSync(dir).filter((file) => /^(blocked|mixed)/.test(file))).toEqual([]);
    } finally {
      vi.unstubAllGlobals();
    }
  },
);
it.each([
  ['db', 'build', '--database', ''],
  ['db', 'update', '--osv', ''],
  ['db', 'update', ''],
  ['db', 'validate', ''],
  ['doctor', '--output='],
  ['inventory', ''],
  ['usage', 'demo', '--symbol', ''],
])(
  'rejects empty CLI arguments before reading, printing or writing defaults (#%# %s)',
  (...args) => {
    const result = cli(...args, '--offline');
    expect(result.status).toBe(1);
    expect(result.stdout).toBe('');
    expect(result.stderr).toMatch(/empty/i);
    expect(readdirSync(dir)).toEqual([]);
  },
);
it('has help, readable errors, offline configuration and an exclusive initializer', () => {
  expect(cli('--help').stdout).toContain('advisories');
  expect(cli('init').status).toBe(0);
  expect(cli('init').status).toBe(1);
  const doctor = json('doctor');
  expect(doctor).toMatchObject({ offline: true, records: 13 });
  for (const command of ['update', 'build']) {
    expect(doctor).toMatchObject({ network: expect.stringContaining('db ' + command + ' --osv') });
    const blocked = cli('db', command, '--osv', 'TEST-01');
    expect(blocked.status).toBe(1);
    expect(blocked.stderr).toContain('Offline mode');
  }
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
it('reports oversized source files across scans and keeps the remaining observations', () => {
  writeFileSync(join(dir, 'ignored.ts'), '');
  truncateSync(join(dir, 'ignored.ts'), 8 * 1024 * 1024 + 1);
  writeFileSync(join(dir, 'api.ts'), "export { paint } from 'ink';");
  writeFileSync(join(dir, 'app.ts'), "import { paint } from './api'; paint();");
  for (const args of [
    ['inventory', '.'],
    ['usage', 'ink', '.'],
    ['impact', 'api.ts', '.'],
  ]) {
    const result = cli(...args, '--fail-on-diagnostics', '--offline', '--format', 'json');
    expect(result.status, result.stderr).toBe(2);
    const report = JSON.parse(result.stdout);
    expect(report.diagnostics).toEqual([
      {
        file: 'ignored.ts',
        line: 1,
        column: 1,
        code: 'READ_ERROR',
        message: expect.stringContaining('8 MiB'),
      },
    ]);
    expect(result.stdout).toContain('app.ts');
    if (args[0] !== 'impact') expect(result.stdout).toContain('STATIC_CALL_OBSERVED');
  }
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

it('filters usage by canonical entry and export while retaining dynamic evidence', () => {
  writeFileSync(
    join(dir, 'app.ts'),
    "import * as ink from '@acme/ink/web';ink.draw();ink.draw.page();ink.drawer();ink[k]();import(input);",
  );
  writeFileSync(join(dir, 'server.ts'), "import {draw} from '@acme/ink/node';draw()");
  const args = ['usage', '@acme/ink/web', '--symbol', 'draw'];
  expect(json(...args)).toMatchObject({
    symbol: 'draw',
    sites: [{ symbol: 'draw' }, { symbol: 'draw.page' }, { state: 'UNKNOWN' }],
    unresolved: [{ packageName: 'UNKNOWN' }],
  });
  expect(json('usage', '@acme/ink')).toMatchObject({
    sites: expect.arrayContaining([expect.objectContaining({ file: 'server.ts' })]),
  });
  for (const format of ['terminal', 'html']) {
    const report = cli(...args, '--format', format);
    expect(report.status, report.stderr).toBe(0);
    expect(report.stdout).toContain('draw.page');
    expect(report.stdout).not.toContain('drawer');
    expect(report.stdout).not.toContain('server.ts');
    expect(report.stdout).toContain('UNKNOWN');
  }
});
it('collects configuration and syntax diagnostics on impact requests', () => {
  writeFileSync(join(dir, 'tsconfig.json'), '{"compilerOptions":{"badFlag":true}}');
  writeFileSync(join(dir, 'api.ts'), 'export const draw=1');
  writeFileSync(join(dir, 'view.ts'), "import {draw} from './api';import './missing';draw(");
  const r = cli('impact', './api.ts', '--fail-on-diagnostics', '--format', 'json');
  expect(r.status, r.stderr).toBe(2);
  expect(JSON.parse(r.stdout)).toMatchObject({
    consumers: [{ file: 'view.ts' }],
    diagnostics: expect.arrayContaining([
      expect.objectContaining({ code: 'TSCONFIG' }),
      expect.objectContaining({ code: 'UNRESOLVED_MODULE', file: 'view.ts' }),
      expect.objectContaining({ code: expect.stringMatching(/^TS\d+$/), file: 'view.ts' }),
    ]),
  });
});
it('traces an internal Svelte component using its original file path', () => {
  writeFileSync(join(dir, 'View.svelte'), "<script>import {draw} from 'ink'</script>{draw()}");
  writeFileSync(
    join(dir, 'App.svelte'),
    "<script>\nimport View from './View.svelte';</script><View/>",
  );
  expect(json('impact', 'View.svelte')).toMatchObject({
    consumers: [{ file: 'App.svelte', path: ['View.svelte', 'App.svelte'], line: 2 }],
    diagnostics: [],
  });
});

it.each(['build', 'update'])(
  'does not create or change a database if db %s cannot reserve its report',
  (operation) => {
    const db = ['--database', 'temp.sqlite'];
    writeFileSync(join(dir, 'existing.json'), 'keep');
    const result = cli('db', operation, ...db, '--output', 'existing.json');
    expect(result.status).toBe(1);
    expect(readFileSync(join(dir, 'existing.json'), 'utf8')).toBe('keep');
    expect(existsSync(join(dir, 'temp.sqlite'))).toBe(false);
    const clash = cli('db', operation, ...db, '--output', 'temp.sqlite');
    expect(clash.status).toBe(1);
    expect(existsSync(join(dir, 'temp.sqlite'))).toBe(false);
  },
);
it.each(['build', 'update'])('keeps db %s reports away from SQLite sidecars', (operation) => {
  for (const suffix of ['-journal', '-wal', '-shm']) {
    const result = cli('db', operation, '--database', 'temp.sqlite', '-o', 'temp.sqlite' + suffix);
    expect(result.status, result.stderr).toBe(1);
    expect(result.stderr).toContain('SQLite');
    expect(readdirSync(dir)).toEqual([]);
  }
});
it.skipIf(process.platform === 'win32')('protects the real journal of a linked database', () => {
  expect(cli('db', 'build', '--database', 'temp.sqlite').status).toBe(0);
  symlinkSync('temp.sqlite', join(dir, 'alias.sqlite'));
  const before = readFileSync(join(dir, 'temp.sqlite'));
  const result = cli('db', 'update', '--database', 'alias.sqlite', '-o', 'temp.sqlite-journal');
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('SQLite');
  expect(readFileSync(join(dir, 'temp.sqlite')).equals(before)).toBe(true);
  expect(existsSync(join(dir, 'temp.sqlite-journal'))).toBe(false);
});
it('keeps read-only reports away from the configured database and its sidecars', () => {
  const args = ['--database', 'new.sqlite'];
  expect(cli('inventory', '.', ...args, '-o', 'new.sqlite').status).toBe(1);
  expect(readdirSync(dir)).toEqual([]);
  expect(cli('db', 'build', ...args).status).toBe(0);
  expect(cli('db', 'export', ...args, '-o', 'new.sqlite-wal').status).toBe(1);
  expect(existsSync(join(dir, 'new.sqlite-wal'))).toBe(false);
  expect(cli('db', 'export', ...args, '-o', 'new.sqlite-backup').status).toBe(0);
  expect(JSON.parse(readFileSync(join(dir, 'new.sqlite-backup'), 'utf8'))).toBeTruthy();
});
it('keeps existing revisions and removes an unused output reservation after errors', () => {
  const db = ['--database', 'test.sqlite'];
  writeFileSync(join(dir, 'first.json'), JSON.stringify({ id: 'FIRST-1' }));
  expect(json('db', 'update', 'first.json', ...db)).toMatchObject({ records: 1 });
  const before = readFileSync(join(dir, 'test.sqlite'));
  expect(cli('db', 'update', ...db, '-o', 'first.json').status).toBe(1);
  expect(readFileSync(join(dir, 'test.sqlite')).equals(before)).toBe(true);
  expect(cli('db', 'build', ...db, '-o', 'result.html', '--format', 'html').status).toBe(1);
  expect(existsSync(join(dir, 'result.html'))).toBe(false);
  const result = cli('db', 'update', ...db, '-o', 'result.html', '--format', 'html');
  expect(result.status, result.stderr).toBe(0);
  expect(readFileSync(join(dir, 'result.html'), 'utf8')).toContain('Database summary');
});
it('rejects empty or entirely unrelated local inputs during validation', () => {
  for (const data of [
    [],
    [{ id: 'OUTSIDE-1', affected: [{ package: { name: 'demo', ecosystem: 'Go' } }] }],
  ]) {
    writeFileSync(join(dir, 'empty.json'), JSON.stringify(data));
    const validation = cli('db', 'validate', 'empty.json');
    expect(validation.status).toBe(1);
    expect(validation.stderr).toContain('no npm or unassigned');
  }
});

it('makes review tasks an opt-in CI signal while preserving reports and diagnostic precedence', () => {
  writeFileSync(join(dir, 'old.d.ts'), 'export function draw():void;');
  writeFileSync(join(dir, 'new.d.ts'), 'export {};');
  const args = [
    'migration',
    '--package',
    'ink',
    '--before',
    'old.d.ts',
    '--after',
    'new.d.ts',
    '--format',
    'json',
  ];
  expect(cli(...args, '--fail-on-review').status).toBe(0);
  writeFileSync(join(dir, 'app.ts'), "import {draw} from 'ink';draw()");
  const ordinary = cli(...args);
  const review = cli(...args, '--fail-on-review');
  expect(ordinary.status).toBe(0);
  expect(review.status, review.stderr).toBe(3);
  expect(JSON.parse(review.stdout)).toEqual(JSON.parse(ordinary.stdout));
  writeFileSync(join(dir, 'broken.ts'), 'const x = ');
  const partial = cli(...args, '--fail-on-diagnostics', '--fail-on-review');
  expect(partial.status).toBe(2);
  expect(JSON.parse(partial.stdout)).toMatchObject({
    tasks: [expect.objectContaining({ symbol: 'draw' })],
  });
  writeFileSync(join(dir, 'new.d.ts'), 'export function draw():void; export const extra: number;');
  expect(cli(...args, '--fail-on-review').status).toBe(0);
});

it.each([
  ['usage', 'ink'],
  ['impact', 'api.ts'],
])('reports %s progress on stderr only', (command, target) => {
  writeFileSync(join(dir, 'api.ts'), "export {draw} from 'ink';");
  const result = cli(command, target, '--debug', '--format', 'json');
  expect(result.status, result.stderr).toBe(0);
  expect(result.stderr).toContain('[debug] Reading project sources');
  expect(result.stderr).toContain('[debug] Resolving modules and scopes');
  expect(JSON.parse(result.stdout)).toMatchObject({ schemaVersion: 2 });
});

it('reviews only the aliased browser entry and writes a report before signalling CI', () => {
  const project = fileURLToPath(new URL('../../../examples/entrypoint-upgrade', import.meta.url));
  const usage = ['usage', '@demo/colors/browser', project, '--symbol', 'mix', '--offline'];
  expect(json(...usage)).toMatchObject({
    sites: [
      {
        file: 'client.ts',
        line: 4,
        column: 43,
        code: 'IMPORT_CONTINUATION',
        specifier: 'palette/browser',
        symbol: 'mix',
      },
    ],
    diagnostics: [],
  });
  for (const format of ['terminal', 'html']) {
    const result = cli(...usage, '--format', format);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('palette/browser');
    expect(result.stdout).toContain('client.ts:4:43');
    expect(result.stdout).not.toContain('server.ts');
  }
  const opts = [
    'migration',
    project,
    '--package',
    '@demo/colors/browser',
    '--before',
    join(project, 'before.d.ts'),
    '--after',
    join(project, 'after.d.ts'),
    '--offline',
    '--format',
    'json',
    '--output',
    'check.json',
    '--fail-on-review',
  ];
  const output = cli(...opts);
  expect(output.status, output.stderr).toBe(3);
  expect(output.stdout).toBe('');
  const report = JSON.parse(readFileSync(join(dir, 'check.json'), 'utf8'));
  expect(report).toMatchObject({
    tasks: [
      { code: 'PARAMETERS_CHANGED', sites: [{ file: 'client.ts', line: 4, column: 43 }] },
      { code: 'RETURN_CHANGED', sites: [{ file: 'client.ts', line: 4, column: 43 }] },
    ],
    review: expect.arrayContaining([
      expect.objectContaining({ symbol: 'reset', quality: 'NOT_OBSERVED' }),
      expect.objectContaining({ symbol: 'contrast', action: 'INFORMATION' }),
    ]),
  });
  expect(cli(...opts).status).toBe(1);
});

it('explains unchanged signatures with a local type change in all migration formats', () => {
  const declaration =
    'interface Options {enabled:string}\ntype Input={opts:Options};\ndeclare function run(x:Input): void; export {run};';
  writeFileSync(join(dir, 'old.d.ts'), declaration);
  writeFileSync(join(dir, 'new.d.ts'), '\n' + declaration.replace('string', 'number'));
  writeFileSync(join(dir, 'app.ts'), "import {run} from 'lib';\nrun(opts);");
  const opts = [
    'migration',
    '.',
    '--package',
    'lib',
    '--before',
    'old.d.ts',
    '--after',
    'new.d.ts',
    '--offline',
  ];
  expect(json(...opts)).toMatchObject({
    tasks: [
      {
        symbol: 'run',
        code: 'PARAMETERS_CHANGED',
        typeEvidence: [
          {
            reference: 'Input',
            changed: 'Options',
            before: { line: 1, column: 11 },
            after: { line: 2, column: 11 },
          },
        ],
      },
    ],
  });
  for (const format of ['terminal', 'html']) {
    const report = cli(...opts, '--format', format, '--fail-on-review');
    expect(report.status, report.stderr).toBe(3);
    expect(report.stdout).toContain('Input → Options');
    expect(report.stdout).toContain('1:11 → 2:11');
    expect(report.stdout).toContain('app.ts:2:1');
  }
});

it('separates explicitly type-only evidence from value-only CI blockers', () => {
  const box = 'declare class Box {value:string} ';
  writeFileSync(join(dir, 'old.d.ts'), box + 'export {Box};');
  writeFileSync(join(dir, 'new.d.ts'), box + 'export type {Box};');
  const args = [
    'migration',
    '.',
    '--package',
    'lib',
    '--before',
    'old.d.ts',
    '--after',
    'new.d.ts',
    '--offline',
    '--fail-on-review',
  ];
  writeFileSync(join(dir, 'app.ts'), "import type {Box} from 'lib'; let b:Box;");
  expect(json(...args)).toMatchObject({
    tasks: [],
    review: [
      {
        symbol: 'Box',
        code: 'VALUE_EXPORT_REMOVED',
        action: 'INFORMATION',
        basis: 'TYPE_ONLY_EVIDENCE',
      },
    ],
  });
  const html = cli(...args, '--format', 'html');
  expect(html.status, html.stderr).toBe(0);
  expect(html.stdout).toContain('TYPE_ONLY_EVIDENCE');
  writeFileSync(join(dir, 'app.ts'), "import {Box} from 'lib'; new Box();");
  const runtime = cli(...args, '--format', 'json');
  expect(runtime.status, runtime.stderr).toBe(3);
  expect(JSON.parse(runtime.stdout)).toMatchObject({
    tasks: [{ symbol: 'Box', action: 'REPLACE_OR_REMOVE' }],
  });
});

it.each([
  ['framework', 768, ['development', 'regression']],
  ['incremental', 416, ['regression', 'EXT']],
] as const)(
  'reports the full %s benchmark with distinct partitions and identical clean results',
  (mode, count, groups) => {
    const reply = cli(
      'benchmark',
      '--' + mode,
      '--format',
      'json',
      '--offline',
      '--output',
      'cases.json',
    );
    expect(reply.status, reply.stderr).toBe(0);
    expect(reply.stdout).toBe('');
    const report = JSON.parse(readFileSync(join(dir, 'cases.json'), 'utf8'));
    expect(report).toMatchObject({ schemaVersion: 2, mode, count, equal: count, diagnostics: [] });
    expect(report.rows).toHaveLength(count);
    expect(Object.keys(report.partitions)).toEqual(groups);
    if (mode === 'incremental') {
      expect(report.partitions.EXT).toMatchObject({
        total: 32,
        tp: 16,
        recognizedUnknown: 6,
        negativeAbstentions: 1,
      });
    }
  },
  60000,
);
