import { expect, it } from 'vitest';
import { analyzeFiles, type FileSet } from '../src/index.js';
import { analyzeImpact } from '../src/v2/index.js';

const project = (entries: unknown, entry = '@work/widgets') => ({
  'packages/widgets/package.json': JSON.stringify({ name: '@work/widgets', exports: entries }),
  'packages/widgets/src/index.ts': "export {wrong as render} from 'fallback'",
  'packages/widgets/src/web.ts': "export {draw as render} from 'browser'",
  'packages/widgets/src/private.ts': "export {secret as render} from 'internal'",
  'app/view.ts': "import {render} from '" + entry + "';render()",
});
const calls = (files: FileSet) =>
  analyzeFiles(files).entries.filter((site) => site.state === 'STATIC_CALL_OBSERVED');

it.each([
  ['./src/web.ts', '@work/widgets'],
  [{ '.': './src/web.js' }, '@work/widgets'],
  [{ './ui': './src/web.ts' }, '@work/widgets/ui'],
  [{ './ui': { import: './src/web.js', default: './src/web.ts' } }, '@work/widgets/ui'],
  [{ './*': './src/*.js' }, '@work/widgets/web'],
  [{ './ui/*': './src/*.js', './*': './src/private.ts' }, '@work/widgets/ui/web'],
  [{ './*': './src/private.ts', './main': './src/web.ts' }, '@work/widgets/main'],
] as const)('uses the public workspace surface %j at %s', (entries, name) => {
  const files = project(entries, name);
  expect(calls(files)).toMatchObject([{ symbol: 'draw', packageName: 'browser' }]);
  expect(analyzeImpact(files, 'packages/widgets/src/web.ts', 'render')).toMatchObject({
    diagnostics: [],
    rows: [{ file: 'app/view.ts', quality: 'CONFIRMED_STATIC' }],
  });
});

it.each([
  [null, '@work/widgets'],
  [{ './ui': './src/web.ts' }, '@work/widgets'],
  [{ '.': './src/index.ts' }, '@work/widgets/private'],
  [{ './*': './src/*.ts', './private': null }, '@work/widgets/private'],
  [{ '.': { node: './src/index.ts', browser: './src/web.ts' } }, '@work/widgets'],
  [{ '.': { default: './src/index.ts', other: './src/missing.ts' } }, '@work/widgets'],
  [{ '.': './../loose.ts' }, '@work/widgets'],
  [{ '.': '/project/packages/loose.ts' }, '@work/widgets'],
  [{ './*': './src/*.ts' }, '@work/widgets/../loose'],
  [{ '.': './missing.js' }, '@work/widgets'],
] as const)('does not guess inaccessible or conflicting entries from %j at %s', (entries, name) => {
  const files = {
    ...project(entries, name),
    'packages/loose.ts': "export {escaped as render} from 'hidden'",
  };
  expect(calls(files)).toEqual([]);
  expect(analyzeFiles(files).diagnostics).toContainEqual(
    expect.objectContaining({ code: 'UNRESOLVED_MODULE', file: 'app/view.ts' }),
  );
});

it('links package and relative output specifiers to included sources without reading generated files', () => {
  const files = {
    ...project(
      { './sub': { types: './types/web.d.ts', import: './lib/web.js' } },
      '@work/widgets/sub',
    ),
    'packages/widgets/tsconfig.json':
      '{"compilerOptions":{"rootDir":"src","outDir":"lib","declaration":true,"declarationDir":"types"},"include":["src/**/*.ts"]}',
    'app/relative.ts': "import {render} from '../packages/widgets/lib/web.js';render()",
  };
  expect(calls(files)).toMatchObject([
    { file: 'app/relative.ts', symbol: 'draw' },
    { file: 'app/view.ts', symbol: 'draw' },
  ]);
  expect(
    analyzeImpact(files, 'packages/widgets/src/web.ts')
      .rows.map((row) => row.file)
      .sort(),
  ).toEqual(['app/relative.ts', 'app/view.ts']);
  expect(analyzeFiles(files).diagnostics).toEqual([]);
});

it.each([
  ['.mts', '.mjs', '.d.mts'],
  ['.cts', '.cjs', '.d.cts'],
  ['.tsx', '.js', '.d.ts'],
])('resolves explicit source/output pairs for %s files', (source, output, types) => {
  const files = {
    ...project(
      { './sub': { types: './dist/use' + types, import: './dist/use' + output } },
      '@work/widgets/sub',
    ),
    'packages/widgets/tsconfig.json':
      '{"compilerOptions":{"jsx":"react-jsx","rootDir":"src","outDir":"dist","declaration":true},"include":["src/**/*"]}',
    ['packages/widgets/src/use' + source]: "export {draw as render} from 'browser'",
  };
  expect(calls(files)).toMatchObject([{ file: 'app/view.ts', symbol: 'draw' }]);
});

it('does not guess an output when two configurations emit the same path', () => {
  const config = (dir: string) =>
    JSON.stringify({ compilerOptions: { rootDir: dir, outDir: 'dist' }, include: [dir + '/**/*'] });
  const files = {
    ...project({ './sub': './dist/web.js' }, '@work/widgets/sub'),
    'packages/widgets/tsconfig.browser.json': config('src'),
    'packages/widgets/tsconfig.server.json': config('backend'),
    'packages/widgets/backend/web.ts': "export {draw as render} from 'server'",
  };
  expect(calls(files)).toEqual([]);
  expect(analyzeFiles(files).diagnostics).toContainEqual(
    expect.objectContaining({ code: 'UNRESOLVED_MODULE' }),
  );
});

const settings = (to: string, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ compilerOptions: { paths: { '@bridge': [to] } }, ...extra });
const bridge = "import {render} from '@bridge';render()";
const callEntries = (files: FileSet) => calls(files).map((s) => [s.file, s.packageName, s.symbol]);
const imports = {
  'a.ts': "export {paint as render} from 'paint-lib'",
  'b.js': "export {doc as render} from 'doc-lib'",
};

it.each(['js', 'jsx', 'cjs', 'mjs'])('selects a jsconfig mapping for a .%s consumer', (ext) => {
  const files = { ...imports, 'jsconfig.json': settings('./b.js'), ['main.' + ext]: bridge };
  expect(callEntries(files)).toEqual([['main.' + ext, 'doc-lib', 'doc']]);
  expect(analyzeImpact(files, 'b.js', 'render').rows).toMatchObject([
    { file: 'main.' + ext, quality: 'CONFIRMED_STATIC' },
  ]);
});
it('keeps same-directory TS and JS mappings separate even if both include everything', () => {
  const files = {
    ...imports,
    'jsconfig.json': settings('./b.js'),
    'tsconfig.json': settings('./a.ts'),
    'app.jsx': bridge,
    'app.tsx': bridge,
    'other.js': bridge,
    'use.ts': bridge,
  };
  const expected = [
    ['app.jsx', 'doc-lib', 'doc'],
    ['app.tsx', 'paint-lib', 'paint'],
    ['other.js', 'doc-lib', 'doc'],
    ['use.ts', 'paint-lib', 'paint'],
  ];
  expect(callEntries(files)).toEqual(expected);
  expect(callEntries(Object.fromEntries(Object.entries(files).reverse()))).toEqual(expected);
});
it('preserves base, deeper, include and exclude priorities across config families', () => {
  const files = {
    ...imports,
    'tsconfig.json': settings('./a.ts'),
    'ui/jsconfig.base.json': settings('../a.ts', { include: ['none'] }),
    'ui/jsconfig.json': settings('../b.js', {
      include: ['src/**/*.js'],
      exclude: ['**/*.test.js'],
    }),
    'ui/src/main.js': bridge,
    'ui/src/main.test.js': bridge,
    'ui/lib.js': bridge,
    'ui-other/start.js': bridge,
  };
  expect(callEntries(files)).toEqual([
    ['ui-other/start.js', 'paint-lib', 'paint'],
    ['ui/lib.js', 'paint-lib', 'paint'],
    ['ui/src/main.js', 'doc-lib', 'doc'],
    ['ui/src/main.test.js', 'paint-lib', 'paint'],
  ]);
});
it('includes sibling source trees under explicit relative patterns and inherited JavaScript paths', () => {
  const files = {
    ...imports,
    'configs/base.json': settings('../b.js'),
    'configs/jsconfig.json': '{"extends":"./base.json","include":["../ui/**/*.js"]}',
    'ui/main.js': bridge,
  };
  expect(callEntries(files)).toEqual([['ui/main.js', 'doc-lib', 'doc']]);
});
it('reports malformed jsconfig files without evaluating any plugins', () => {
  expect(analyzeFiles({ 'jsconfig.json': '{', 'main.js': bridge }).diagnostics).toContainEqual(
    expect.objectContaining({ file: 'jsconfig.json', code: 'TSCONFIG' }),
  );
});
