import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { reportSchema } from '../packages/core/dist/index.js';

interface Verification {
  root: string;
  stage: string;
  archives: Record<string, string>;
  workspace: { version: string; packageManager: string; devDependencies: Record<string, string> };
  pnpm: (cwd: string, ...args: string[]) => string;
}

/** All package inputs are built here. The example tree is only read by the CLI. */
export function prepareConsumer(
  { root, stage, archives, workspace, pnpm }: Verification,
  prepareMetadata: boolean,
) {
  const local = Object.fromEntries(
    Object.entries(archives).map(([name, file]) => [name, 'file:./' + file]),
  );
  const devDependencies = {
    typescript: workspace.devDependencies.typescript,
    '@types/node': workspace.devDependencies['@types/node'],
  };
  const manifest = {
    name: 'reachscope-local',
    version: workspace.version,
    private: true,
    type: 'module',
    packageManager: workspace.packageManager,
    dependencies: local,
    devDependencies,
  };
  const save = (file: string, text: string) => writeFileSync(join(stage, file), text);
  const pnpmHere = (...args: string[]) => pnpm(stage, ...args);
  save('package.json', JSON.stringify(manifest, null, 2) + '\n');
  save(
    'pnpm-workspace.yaml',
    'packages: ["."]\noverrides:\n' +
      Object.entries(local)
        .map(([name, path]) => '  "' + name + '": "' + path + '"')
        .join('\n') +
      '\n',
  );
  // Start with the workspace lock so cached third-party versions are preferred.
  const sourceLock = readFileSync(join(root, 'pnpm-lock.yaml'), 'utf8');
  save('pnpm-lock.yaml', sourceLock);
  // A frozen workspace install can leave the registry mirror empty on a new runner.
  // Only resolution of this temporary manifest may request missing package metadata.
  try {
    pnpmHere(
      'install',
      prepareMetadata ? '--prefer-offline' : '--offline',
      '--lockfile-only',
      '--ignore-scripts',
      '--no-frozen-lockfile',
    );
  } catch (error) {
    if (
      !prepareMetadata &&
      error instanceof Error &&
      error.message.includes('ERR_PNPM_NO_OFFLINE_META')
    ) {
      throw new Error(
        'pnpm needs cached registry metadata to resolve the temporary consumer. ' +
          'On a connected build machine run pnpm release:verify --prepare-metadata once, then retry offline.',
        { cause: error },
      );
    }
    throw error;
  }
  const resolved = readFileSync(join(stage, 'pnpm-lock.yaml'), 'utf8');
  const localOrPinned = /integrity: (sha512-[A-Za-z0-9+/=]+)(, tarball: file:reachscope-[^}]+)?/g;
  for (const [, integrity, localFile] of resolved.matchAll(localOrPinned)) {
    assert.ok(
      localFile || (integrity && sourceLock.includes(integrity)),
      'Unexpected consumer dependency outside workspace lock',
    );
  }
  assert.ok(
    !resolved.includes('link:') && !resolved.includes('workspace:'),
    'Local link in consumer lock',
  );
}

export function verifyConsumer({ root, stage, archives, workspace, pnpm }: Verification) {
  const save = (file: string, text: string) => writeFileSync(join(stage, file), text);
  const pnpmHere = (...args: string[]) => pnpm(stage, ...args);
  pnpmHere('install', '--offline', '--ignore-scripts', '--frozen-lockfile');
  for (const name of Object.keys(archives)) {
    assert.deepEqual(
      readFileSync(join(stage, 'node_modules', name, 'LICENSE')),
      readFileSync(join(root, 'LICENSE')),
    );
  }
  save(
    'consumer.ts',
    [
      ...Object.keys(archives).map((name) => "import '" + name + "';"),
      "import {Session,compareApi,analyzeUsage,selectUsage,review,analyzeImpact} from '@reachscope/core/semantic';",
      "import {semanticSchema} from '@reachscope/shared/semantic';",
      "semanticSchema.parse(new Session().update({'example.ts':'export {}'}).report);",
      "if(compareApi('export const f:string;', 'export {};').length!==1)throw new Error('Missing API comparison');",
      "const valueModule='declare class Box { x: number } export { Box };';",
      "const typeModule=valueModule.replace('export {','export type {');",
      'const compact=compareApi(valueModule,typeModule);',
      "const originalCode:'REMOVED_EXPORT'|'ADDED_EXPORT'|'OVERLOADS_CHANGED'|'PARAMETERS_CHANGED'|'RETURN_CHANGED'|'GENERICS_CHANGED'|'SHAPE_CHANGED'=compact[0].code;",
      "if(originalCode!=='SHAPE_CHANGED'||compact[0].valueChange?.code!=='VALUE_EXPORT_REMOVED')throw new Error('Missing compact export change');",
      "if(!compact[0].before?.[0]?.shape)throw new Error('Missing legacy signature fields');",
      'const details=compareApi(valueModule,typeModule,{valueExports:true});',
      "if(details[0].code!=='VALUE_EXPORT_REMOVED')throw new Error('Missing detailed export change');",
      "const oldTypes='type Param={a:string};declare function run(p:Param):void;export {run};';",
      "const cause=compareApi(oldTypes,oldTypes.replace('string','number'))[0]?.typeEvidence?.[0];",
      "if(cause?.changed!=='Param'||cause.before?.column!==6)throw new Error('Missing local type evidence');",
      "const source = { 'api.ts': \"export {draw} from 'paint/web'\", 'view.ts': \"import {draw} from './api';draw()\" };",
      'const usage=semanticSchema.parse(analyzeUsage(source));',
      "const originalQuality:'UNKNOWN'|'NOT_OBSERVED'|'POSSIBLE'|'CONFIRMED_STATIC'=review('other',compact,usage)[0].quality;",
      "if(originalQuality!=='NOT_OBSERVED')throw new Error('Incorrect review scope');",
      "if(!selectUsage(usage,'paint/web','draw').sites.some(s=>s.state==='STATIC_CALL_OBSERVED'))throw new Error('Missing subpath');",
      "if(!review('paint/web',compareApi('export function draw():void;','export {};'),usage).length)throw new Error('Missing review');",
      "if(analyzeImpact(source,'api.ts','draw').rows[0]?.file!=='view.ts')throw new Error('Missing consumer');",
      "import {analyzeFiles,assess} from '@reachscope/core';",
      "import {renderHtml} from '@reachscope/reporter';",
      "import {inventorySchema} from '@reachscope/shared';",
      "import {reportSchema} from '@reachscope/core/contracts';",
      "import {currentRecords} from '@reachscope/database/snapshot';",
      "import {benchmarkSchema} from '@reachscope/benchmark/contracts';",
      "const evidence = analyzeFiles({'sample.ts': \"import {ink} from 'paint'; ink()\"});",
      'const report = reportSchema.parse(assess(inventorySchema.parse(evidence),currentRecords([])));',
      'const html:string=renderHtml(report);',
      "if (!html.includes('STATIC_CALL_OBSERVED') || !benchmarkSchema) throw new Error('Missing evidence');",
    ].join('\n') + '\n',
  );
  // Compile the actual documented API snippets against installed tarballs.
  // They are typechecked separately from the executable smoke program.
  const examples: string[] = [];
  for (const guide of ['packages', 'semantic']) {
    const source = readFileSync(join(root, 'apps/docs/reference', guide + '.md'), 'utf8');
    const snippets = [...source.matchAll(/^```ts\r?\n([\s\S]*?)^```\s*$/gm)];
    assert.ok(snippets.length, 'Missing TypeScript examples in ' + guide);
    for (const [, body] of snippets) {
      assert.ok(body);
      const path = guide + '-' + examples.length + '.ts';
      save(path, body);
      examples.push(path);
    }
  }
  pnpmHere(
    'exec',
    'tsc',
    '--noEmit',
    '--strict',
    '--target',
    'ES2024',
    '--module',
    'NodeNext',
    '--types',
    'node',
    'consumer.ts',
    ...examples,
  );
  pnpmHere('exec', 'node', 'consumer.ts');
  const cli = (...args: string[]) => pnpmHere('exec', 'reachscope', '--offline', ...args);
  assert.equal(cli('--version').trim(), workspace.version);
  const database = ['--database', 'release.sqlite'];
  cli('db', 'build', ...database);
  const result = reportSchema.parse(
    JSON.parse(
      cli('advisories', join(root, 'examples/vue-project'), ...database, '--format', 'json'),
    ),
  );
  assert.equal(result.database.source, 'LOCAL_DATABASE');
  assert.ok(result.advisories.length > 0);
  assert.ok(
    result.inventory.entries.some(
      (e) => e.method === 'vue-template' && e.state === 'STATIC_CALL_OBSERVED',
    ),
  );
  const upgrade = join(root, 'examples/entrypoint-upgrade');
  const usage = cli('usage', '@demo/colors/browser', upgrade, '--symbol', 'mix');
  assert.match(usage, /client\.ts:4:43/);
  assert.match(usage, /palette\/browser/);
  assert.doesNotMatch(usage, /server\.ts/);
  const review = cli(
    'migration',
    upgrade,
    '--package',
    '@demo/colors/browser',
    '--before',
    join(upgrade, 'before.d.ts'),
    '--after',
    join(upgrade, 'after.d.ts'),
    '--format',
    'html',
  );
  assert.match(review, /PARAMETERS_CHANGED/);
  assert.match(review, /RETURN_CHANGED/);
  assert.doesNotMatch(review, /server\.ts/);
  const indirect = join(root, 'examples/indirect-change');
  const localType = cli(
    'migration',
    indirect,
    '--package',
    '@demo/jobs',
    '--before',
    join(indirect, 'before.d.ts'),
    '--after',
    join(indirect, 'after.d.ts'),
  );
  assert.match(localType, /Input → Options/);
  assert.match(localType, /app\.ts:3:1/);
  for (const suite of ['predictions', 'challenge']) {
    const report = cli(
      'benchmark',
      '--format',
      'json',
      ...(suite === 'challenge' ? ['--challenge'] : []),
    );
    assert.deepEqual(
      JSON.parse(report),
      JSON.parse(readFileSync(join(root, 'research/results/v1', suite + '.json'), 'utf8')),
    );
  }
  console.log(
    `Offline consumer passed · strict declarations, ${examples.length} guide snippets, Node ESM, executable, SQLite, Vue, migrations and both benchmarks`,
  );
}
