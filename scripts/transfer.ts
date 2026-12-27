import { strictEqual } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { analyzeFiles } from '../packages/core/dist/index.js';
import { analyzeUsage, Session, compareApi } from '../packages/core/dist/v2/index.js';
import { canonicalJson } from '../packages/shared/dist/index.js';

// Manual source anchors. No compiler positions or predictions enter the oracle.
const anchors: [string, string, string, string, number, string, boolean][] = [
  [
    'ajv@8.20.0',
    'ajv/lib/standalone/instance.ts',
    'require-from-string',
    '*',
    24,
    'requireFromString(',
    true,
  ],
  ['ajv@8.20.0', 'ajv/lib/compile/resolve.ts', 'json-schema-traverse', '*', 102, 'traverse(', true],
  ['ajv@8.20.0', 'ajv/lib/compile/resolve.ts', 'fast-deep-equal', '*', 143, 'equal(', true],
  ['ajv-formats@3.0.1', 'ajv-formats/src/index.ts', 'ajv', 'Name', 28, 'Name(', true],
  ['ajv-formats@3.0.1', 'ajv-formats/src/index.ts', 'ajv', 'Name', 29, 'Name(', true],
  ['ajv-formats@3.0.1', 'ajv-formats/src/limit.ts', 'ajv', 'KeywordCxt', 47, 'KeywordCxt(', true],
  ['ajv-formats@3.0.1', 'ajv-formats/src/limit.ts', 'ajv', 'or', 58, 'or(', true],
  ['ajv-formats@3.0.1', 'ajv-formats/src/limit.ts', 'ajv', 'getProperty', 81, 'getProperty(', true],
  ...[15, 20, 54, 59].map((line): [string, string, string, string, number, string, boolean] => [
    'find-up@5.0.0',
    '.pnpm/find-up@5.0.0/node_modules/find-up/index.js',
    'locate-path',
    line < 50 ? '*' : 'sync',
    line,
    line < 50 ? 'locatePath(' : 'sync(',
    true,
  ]),
  [
    'find-up@5.0.0',
    '.pnpm/find-up@5.0.0/node_modules/find-up/index.js',
    'path-exists',
    '*',
    85,
    'pathExists',
    false,
  ],
  [
    'find-up@5.0.0',
    '.pnpm/find-up@5.0.0/node_modules/find-up/index.js',
    'path-exists',
    'sync',
    87,
    'sync;',
    false,
  ],
  [
    'locate-path@6.0.0',
    '.pnpm/locate-path@6.0.0/node_modules/locate-path/index.js',
    'p-locate',
    '*',
    37,
    'pLocate(',
    true,
  ],
];
const hash = (text: string) => createHash('sha256').update(text).digest('hex');
const rows = anchors.map(([project, path, packageName, symbol, line, token, expected]) => {
  const text = readFileSync('node_modules/' + path, 'utf8');
  const input = text.split(/\r?\n/)[line - 1] ?? '';
  if (!input.includes(token) || input.indexOf(token) !== input.lastIndexOf(token))
    throw new Error('Review anchor in ' + path + ' at ' + line);
  const column = input.indexOf(token) + 1,
    file = path.split('/').at(-1) ?? 'source.ts';
  const files = { [file]: text };
  function match(s: {
    state: string;
    line: number;
    column: number;
    packageName: string;
    symbol: string;
  }) {
    return (
      s.state === 'STATIC_CALL_OBSERVED' &&
      s.line === line &&
      s.column === column &&
      s.packageName === packageName &&
      s.symbol === symbol
    );
  }
  const session = new Session();
  session.update({ [file]: 'export {}' });
  const complete = analyzeUsage(files);
  const edited = session.update(files).report;
  return {
    project,
    path,
    sha256: hash(text),
    packageName,
    symbol,
    line,
    column,
    expected,
    C: analyzeFiles(files).entries.some(match),
    D: complete.sites.some(match),
    E: edited.sites.some(match),
    equal: canonicalJson(complete) === canonicalJson(edited),
  };
});
const base = 'export function read<T>(item:T):T;';
const changes: [string, string, string[]][] = [
  ['removal', 'export {};', ['REMOVED_EXPORT']],
  ['rename-argument', 'export function read<T>(value:T):T;', []],
  ['constraint', 'export function read<T extends number>(item:T):T;', ['GENERICS_CHANGED']],
  ['arity', 'export function read<T>(item:T,options?:string):T;', ['PARAMETERS_CHANGED']],
  ['result', 'export function read<T>(item:T):string;', ['RETURN_CHANGED']],
  ['overload', base + 'export function read(item:number):boolean;', ['OVERLOADS_CHANGED']],
  ['addition', base + 'export const extra:boolean;', ['ADDED_EXPORT']],
  ['alias', 'declare function inner<T>(item:T):T;export {inner as read};', []],
];
const evolution = changes.map(([name, after, expected]) => ({
  name,
  after,
  expected,
  actual: compareApi(base, after).map((c) => c.code),
}));
const output = JSON.stringify({ schemaVersion: 2, rows, base, evolution }, null, 2) + '\n';
const name = 'results/v2/revised/independent.json';
if (process.argv.includes('--verify'))
  strictEqual(hash(output), hash(readFileSync('research/' + name, 'utf8')));
else {
  mkdirSync('artifacts/research/results/v2/revised', { recursive: true });
  writeFileSync('artifacts/research/' + name, output);
}
console.log('Independent source anchors and API changes', hash(output));
