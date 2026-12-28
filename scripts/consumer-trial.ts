import { strictEqual } from 'node:assert';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import ts from 'typescript';
import { z } from '../packages/shared/dist/index.js';
import { analyzeUsage, compareApi, review } from '../packages/core/dist/v2/index.js';

const raw = readFileSync('research/benchmarks/v3/consumers.json');
const samples = z
  .array(
    z.strictObject({
      id: z.string().regex(/^USE-\d+$/),
      group: z.string(),
      before: z.string(),
      after: z.string(),
      consumer: z.string(),
      expected: z.enum(['ERROR', 'CLEAN']),
    }),
  )
  .min(1)
  .parse(JSON.parse(raw.toString('utf8')));
strictEqual(samples.length, new Set(samples.map((row) => row.id)).size);
const options: ts.CompilerOptions = {
  strict: true,
  noEmit: true,
  types: [],
  noLib: true,
  skipDefaultLibCheck: true,
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.Preserve,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
};
const lib = dirname(ts.getDefaultLibFilePath(options));
const libs = new Map(
  ['lib.es5.d.ts', 'lib.decorators.d.ts', 'lib.decorators.legacy.d.ts'].map((name) => {
    const text = readFileSync(join(lib, name), 'utf8');
    return [
      '/' + name,
      ts.createSourceFile('/' + name, text, ts.ScriptTarget.ESNext, true),
    ] as const;
  }),
);

// Independent strict type checking. Only the pinned standard library and
// the two synthetic inputs for this variant are visible to the compiler.
function diagnostics(consumer: string, declaration: string) {
  const files = new Map(libs);
  const app = '/example.ts';
  const module = '/node_modules/palette/index.d.ts';
  files.set(app, ts.createSourceFile(app, consumer, ts.ScriptTarget.ESNext, true));
  files.set(module, ts.createSourceFile(module, declaration, ts.ScriptTarget.ESNext, true));
  const host: ts.CompilerHost = {
    getSourceFile: (name) => files.get(name),
    readFile: (name) => files.get(name)?.text,
    fileExists: (name) => files.has(name),
    getCanonicalFileName: (name) => name,
    getCurrentDirectory: () => '/',
    getDefaultLibFileName: () => '/lib.es5.d.ts',
    useCaseSensitiveFileNames: () => true,
    getNewLine: () => '\n',
    writeFile: () => {
      throw new Error('Compiler emission is disabled');
    },
  };
  const program = ts.createProgram([...files.keys()], options, host);
  return ts.getPreEmitDiagnostics(program).map((d) => {
    if (!d.file || d.file.fileName !== app)
      throw new Error(
        'Invalid experiment input TS' +
          d.code +
          ' ' +
          ts.flattenDiagnosticMessageText(d.messageText, ' '),
      );
    const { line, character } = d.file.getLineAndCharacterOfPosition(d.start ?? 0);
    return { code: d.code, line: line + 1, column: character + 1 };
  });
}
const rows = samples.map(({ id, group, before, after, consumer, expected }) => {
  const initial = diagnostics(consumer, before);
  const diagnosticsAfter = diagnostics(consumer, after);
  const actual = diagnosticsAfter.length ? 'ERROR' : 'CLEAN';
  const analysis = analyzeUsage({ 'example.ts': consumer });
  const changes = compareApi(before, after, { valueExports: true });
  const tasks = review('palette', changes, analysis)
    .filter((c) => c.action !== 'INFORMATION' && c.quality !== 'NOT_OBSERVED')
    .map(({ symbol, code, quality }) => ({ symbol, code, quality }));
  return { id, group, expected, initial, actual, diagnosticsAfter, tasks };
});
const errors = rows.filter((r) => r.actual === 'ERROR');
process.stdout.write(
  JSON.stringify(
    {
      inputSha256: createHash('sha256').update(raw).digest('hex'),
      compiler: ts.version,
      count: rows.length,
      initialErrors: rows.filter((r) => r.initial.length).length,
      unexpected: rows.filter((r) => r.expected !== r.actual).length,
      errors: errors.length,
      flaggedErrors: errors.filter((r) => r.tasks.length).length,
      flaggedClean: rows.filter((r) => r.actual === 'CLEAN' && r.tasks.length).length,
      rows,
    },
    null,
    2,
  ) + '\n',
);
