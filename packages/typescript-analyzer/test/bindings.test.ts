import { describe, expect, it } from 'vitest';
import { analyzeFiles, type FileSet } from '../src/index.js';

function scan(input: string | FileSet) {
  const inventory = analyzeFiles(typeof input === 'string' ? { 'main.ts': input } : input);
  const calls = inventory.entries.filter((e) => e.state === 'STATIC_CALL_OBSERVED');
  return { ...inventory, calls, names: calls.map((e) => e.packageName + ':' + e.symbol) };
}
describe('binding resolution', () => {
  it('traces aliases, optional access, constructors and default methods', () => {
    const { names } = scan(`import api, { format as f, Widget } from '@lab/ink/extra';
   import * as ink from '@lab/ink';
   const copy = (f as typeof f)!; copy?.(); api.draw(); new Widget(); ink?.line?.(); api();`);
    expect(names).toEqual([
      '@lab/ink:format',
      '@lab/ink:default.draw',
      '@lab/ink:Widget',
      '@lab/ink:line',
      '@lab/ink:default',
    ]);
  });
  it('keeps reference-only aliases and shorthand properties distinct from calls', () => {
    const { entries, calls } = scan(
      "import {paint} from 'ink'; const options={paint}; items.map(paint); const unused=paint;",
    );
    expect(calls).toEqual([]);
    expect(entries.filter((e) => e.state === 'REFERENCED')).toHaveLength(3);
  });
  it('respects shadowing, unrelated properties and node builtins', () => {
    const r = scan(`import {format} from 'ink'; import {readFile} from 'node:fs';
     function f(format:()=>void){ format(); }
     const x={format(){}}; x.format(); function local(require:Function){require('ghost').run()}
     readFile('local'); format();`);
    expect(r.names).toEqual(['ink:format']);
    expect(r.entries.every((e) => e.packageName === 'ink')).toBe(true);
  });
  it('handles compiler paths, re-exports, stars, default assignments and local aliases', () => {
    const r = scan({
      'tsconfig.json': '{"compilerOptions":{"paths":{"@/*":["./src/*"]}}}',
      'src/leaf.ts':
        "import original from 'ink'; export default original; export {format as prepare} from 'ink';",
      'src/index.ts':
        "export {prepare as renamed,default as main} from './leaf.js'; export * from 'extras';",
      'main.ts': "import {renamed,main,extra} from '@/index'; renamed(); main(); extra();",
    });
    expect(r.diagnostics).toEqual([]);
    expect(r.names).toEqual(['ink:format', 'ink:default', 'extras:extra']);
  });
  it('resolves namespaces through a local barrel and avoids cycles', () => {
    const r = scan({
      'a.ts': "export * from './b'; export * as tools from 'ink'",
      'b.ts': "export * from './a'",
      'use.ts': "import * as facade from './a'; facade.tools.paint(); facade.missing();",
    });
    expect(r.names).toEqual(['ink:paint']);
  });
  it('handles CommonJS loaders, dynamic import literals and destructuring', () => {
    const r = scan(`const { format: fmt } = require('ink');
   const c = require('chalk'); import compat = require('compat');
   fmt(); c.red(); require('ink').draw(); compat.run();
   const lib=await import('extra'); lib.go();`);
    expect(r.names).toEqual(['ink:format', 'chalk:red', 'ink:draw', 'compat:run', 'extra:go']);
  });
  it('tracks computed constants, dynamic keys and mutable aliases conservatively', () => {
    const r = scan(`import * as tools from 'ink';
  const key='draw'; tools[key](); tools['paint'](); tools[other]();
  let copy=tools.run; copy=()=>{}; copy(); require(input);
  const x = condition ? tools.a : tools.b; x();`);
    expect(r.names).toEqual(['ink:draw', 'ink:paint']);
    expect(r.entries.filter((e) => e.state === 'UNKNOWN').length).toBeGreaterThanOrEqual(4);
  });
  it('never counts type-only evidence as calls', () => {
    const r = scan(
      "import type {Shape} from 'ink'; import {type Color} from 'ink'; type A = Shape & Color; Shape();",
    );
    expect(r.names).toEqual([]);
    expect(r.entries.filter((e) => e.kind === 'type')).toHaveLength(4);
    expect(r.entries.some((e) => e.state === 'UNKNOWN')).toBe(true);
  });
  it('exposes syntax and local resolution diagnostics and handles missing dependencies', () => {
    const r = scan(
      "import {f} from './missing'; import {g} from 'npm-package'; g(); const broken = ",
    );
    expect(r.names).toEqual(['npm-package:g']);
    expect(r.diagnostics.some((e) => e.code === 'UNRESOLVED_MODULE')).toBe(true);
    expect(r.diagnostics.some((e) => e.code.startsWith('TS'))).toBe(true);
  });
  it('preserves one-based UTF-16 locations and stable output', () => {
    const files = {
      'file.ts': "import {f} from 'ink';\r\n'🌐'; f()",
      'manifest/package.json': '{"dependencies":{"ink":"^2","other":"1.0.0"}}',
    };
    const result = scan(files);
    expect(result.calls[0]).toMatchObject({ line: 2, column: 7 });
    expect(result.entries.find((e) => e.state === 'NOT_OBSERVED')?.packageName).toBe('other');
    expect(scan(Object.fromEntries(Object.entries(files).reverse()))).toEqual(result);
  });
  it('handles distinct configs, extends, workspace module entries and npm aliases', () => {
    const files = {
      'tsconfig.base.json': '{"compilerOptions":{"strict":true}}',
      'apps/a/tsconfig.app.json':
        '{"extends":"../../tsconfig.base.json","compilerOptions":{"paths":{"$utils":["./a.ts"]}},"include":["*.ts"]}',
      'apps/b/tsconfig.json': '{"compilerOptions":{"paths":{"$utils":["./b.ts"]}}}',
      'apps/a/a.ts': "export {go} from 'one';",
      'apps/b/b.ts': "export {go} from 'two';",
      'apps/a/index.ts': "import {go} from '$utils'; go();",
      'apps/b/index.ts':
        "import {go} from '$utils'; import {run} from '@repo/core'; import {alias} from 'nick'; go(); run(); alias();",
      'apps/b/package.json': '{"dependencies":{"nick":"npm:@lab/original@1"}}',
      'libs/package.json': '{"name":"@repo/core","source":"src/index.ts"}',
      'libs/src/index.ts': "export {run} from 'three';",
    };
    const r = scan(files);
    expect(r.diagnostics).toEqual([]);
    expect(r.names).toEqual(['one:go', 'two:go', 'three:run', '@lab/original:alias']);
  });
});
it('prefers a consuming config over a sibling base config', () => {
  const r = scan({
    'tsconfig.app.json':
      '{"extends":"./tsconfig.base.json","compilerOptions":{"paths":{"@/*":["./src/*"]}}}',
    'tsconfig.base.json': '{"compilerOptions":{"strict":true}}',
    'src/a.ts': "export {go} from 'ink';",
    'src/b.ts': "import {go} from '@/a'; go()",
  });
  expect(r.names).toEqual(['ink:go']);
});
it('marks missing aliases and follows qualified type references', () => {
  const r = scan(
    "import type * as lib from 'ink'; type A=lib.Shape; import {x} from '@/absent'; x();",
  );
  expect(r.diagnostics.map((d) => d.code)).toContain('UNRESOLVED_MODULE');
  expect(r.entries).toContainEqual(
    expect.objectContaining({ state: 'REFERENCED', symbol: 'Shape', kind: 'type' }),
  );
  expect(r.calls).toHaveLength(0);
});
it('avoids attributing methods on factory results to package exports', () => {
  const r = scan("import * as p from 'ink'; const f = p.make(); f.run()");
  expect(r.names).toEqual(['ink:make']);
  expect(r.entries.some((e) => e.state === 'UNKNOWN')).toBe(true);
});
it('follows simple local member assignments while treating mutation or escape as unknown', () => {
  const r = scan(`import {mix as blend} from 'palette';const local={draw:blend};local.draw('red');
 const shorthand={blend}; shorthand.blend();
 const changed={draw:blend};changed.draw=()=>0;changed.draw();
 const exposed={run:blend}; useElsewhere(exposed);exposed.run();
 const clone={...local};clone.draw();`);
  expect(r.names).toEqual(['palette:mix']);
  expect(
    r.entries.filter((e) => e.state === 'UNKNOWN' && e.kind === 'dynamic').length,
  ).toBeGreaterThanOrEqual(2);
});
it('keeps uncomplicated object and array member calls with their true names', () => {
  const r = scan(
    "import {mix,join} from 'palette'; const o={draw:mix};o.draw();const l=[mix,join];l[1]();l[key]();",
  );
  expect(r.names).toEqual(['palette:mix', 'palette:join']);
  expect(r.entries.some((e) => e.state === 'UNKNOWN')).toBe(true);
});
it('preserves uncertainty across injected objects and opaque function returns', () => {
  const r = scan(
    "import * as p from 'palette';const view=new Proxy(p,handlers); view.draw(); select(p.mix)();",
  );
  expect(r.calls).toEqual([]);
  expect(r.entries.filter((e) => e.state === 'UNKNOWN')).toHaveLength(2);
});
it('follows immutable value paths through nested literals, computed keys and tuple declarations', () => {
  const r = scan(`import {mix} from 'palette';const pack={tools:{run:mix}};pack.tools.run();
 const {apply}={apply:mix};apply();const [alias]=[mix] as const;alias();(0,mix)();
 const lookup={run:mix}; const key='r'+'un';lookup[key]();const name='run' as const;lookup[name]();
 const shelf=Object.freeze({mix});shelf.mix();`);
  expect(r.names).toEqual(Array(7).fill('palette:mix'));
});
it('does not trust arbitrary freezing helpers, cyclic strings or unknown nested mutations', () => {
  const r = scan(`import {mix} from 'palette';const Object={freeze(x:unknown){return {mix:()=>0}}};
 const a=Object.freeze({mix});a.mix(); const lookup={mix}; const x=y, y=x;lookup[x]();
 const obj={tools:{mix}};obj.tools.mix=()=>{}; obj.tools.mix();`);
  expect(r.calls).toHaveLength(0);
});
it('retains erased bindings through type-only namespaces, local exports and star barrels', () => {
  const r = scan({
    'leaf.ts': "export {paint} from 'ink';",
    'local.ts': "import {paint} from 'ink'; export type {paint};",
    'star.ts': "export type * from './leaf';",
    'mixed.ts': "export type * from './leaf'; export {draw} from 'ink';",
    'use.ts': `import type * as lib from './leaf'; lib.paint();
    import {paint} from './local'; paint();
    import {paint as copy} from './star'; copy();
    import {paint as brush, draw} from './mixed'; brush(); draw();`,
  });
  expect(r.names).toEqual(['ink:draw']);
  expect(r.entries.filter((e) => e.file === 'use.ts' && e.state === 'UNKNOWN')).toHaveLength(4);
  expect(r.entries.filter((e) => e.file === 'local.ts' && e.kind === 'type')).toHaveLength(1);
});

it('does not attribute Promise methods or unawaited members to the imported namespace', () => {
  const r = scan(`import('ink').then(tool => tool.paint());
    const p = import('ink'); p.then(cb); p.paint();
    const lib = await p; lib.paint();
    (await import('ink')).mix();
    const {draw} = await import('ink'); draw();`);
  expect(r.names).toEqual(['ink:paint', 'ink:mix', 'ink:draw']);
  expect(
    r.entries.filter((e) => e.state === 'UNKNOWN' && e.packageName === 'ink').length,
  ).toBeGreaterThanOrEqual(3);
  expect(r.entries.filter((e) => e.state === 'IMPORTED')).toHaveLength(4);
});

it('keeps competing star re-exports ambiguous when a checker sees only the local module', () => {
  const r = scan({
    'leaf.ts': "export {paint} from 'ink';",
    'both.ts': "export * from './leaf'; export * from 'paper';",
    'explicit.ts': "export * from './leaf'; export * from 'paper'; export {paint} from 'paintbox';",
    'use.ts':
      "import {paint} from './both'; paint(); import {paint as safe} from './explicit'; safe()",
  });
  expect(r.names).toEqual(['paintbox:paint']);
  expect(r.entries.some((e) => e.state === 'UNKNOWN' && e.file === 'use.ts')).toBe(true);
});

describe('manifest ownership', () => {
  it('resolves aliases against the nearest declaring ancestor, not a sibling with a shared prefix', () => {
    const source = "import {open} from 'compat/client'; open()";
    const r = scan({
      'package.json': '{"dependencies":{"compat":"npm:@acme/root@2"}}',
      'app/package.json': '{"devDependencies":{"compat":"npm:@acme/app@1"}}',
      'app/src/package.json': '{"name":"@app/src"}',
      'app/src/deep/index.ts': source,
      'application/view.ts': source,
      'examples/index.ts': source,
    });
    expect(r.names).toEqual(['@acme/app:open', '@acme/root:open', '@acme/root:open']);
  });

  it('uses an explicit npm alias even when a sibling workspace uses the alias as its package name', () => {
    const r = scan({
      'client/package.json': '{"dependencies":{"compat":"npm:@acme/renderer@^1"}}',
      'client/view.ts': "import {render} from 'compat';render()",
      'lib/package.json': '{"name":"compat","source":"index.ts"}',
      'lib/index.ts': "export {wrong as render} from 'sibling'",
      'demo/view.ts': "import {render} from 'compat';render()",
    });
    expect(r.names).toEqual(['@acme/renderer:render', 'sibling:wrong']);
  });

  it('leaves conflicting dependency identities visible without choosing one by section order', () => {
    const r = scan({
      'package.json':
        '{"devDependencies":{"alias":"npm:first@1"},"dependencies":{"alias":"npm:other@1"}}',
      'app.ts': "import {draw} from 'alias';draw()",
    });
    expect(r.calls).toEqual([]);
    expect(r.diagnostics).toContainEqual(
      expect.objectContaining({ file: 'package.json', code: 'CONFLICTING_DEPENDENCY' }),
    );
    expect(r.entries).toContainEqual(
      expect.objectContaining({
        specifier: 'alias',
        state: 'UNKNOWN',
        packageName: 'UNKNOWN',
        file: 'app.ts',
      }),
    );
    expect(r.entries.filter((e) => e.state === 'DEPENDENCY_DECLARED')).toHaveLength(2);
  });

  it('accepts multiple declaration sections that point at the same package', () => {
    const r = scan({
      'package.json':
        '{"devDependencies":{"alias":"npm:first@1"},"peerDependencies":{"alias":"npm:first@^1"}}',
      'app.ts': "import {draw} from 'alias'; draw()",
    });
    expect(r.names).toEqual(['first:draw']);
    expect(r.diagnostics).toEqual([]);
  });

  it('does not silently choose the last workspace when local names collide', () => {
    const r = scan({
      'x/package.json': '{"name":"@app/ui"}',
      'x/index.ts': "export {open} from 'first'",
      'y/package.json': '{"name":"@app/ui"}',
      'y/index.ts': "export {open} from 'second'",
      'main.ts': "import {open} from '@app/ui';open()",
    });
    expect(r.calls).toEqual([]);
    expect(r.diagnostics.map((d) => d.code)).toContain('AMBIGUOUS_WORKSPACE');
    expect(r.entries).toContainEqual(
      expect.objectContaining({ specifier: '@app/ui', state: 'UNKNOWN', file: 'main.ts' }),
    );
  });
});
