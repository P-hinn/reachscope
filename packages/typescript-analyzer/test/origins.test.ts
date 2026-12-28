import { expect, it } from 'vitest';
import { semantic } from '../src/v2/index.js';

const sites = (source: string) => semantic({ 'client.ts': source }).sites;
const calls = (source: string) => sites(source).filter((s) => s.state === 'STATIC_CALL_OBSERVED');
const imported = "import {draw} from 'ink';";
const box = imported + 'const obj={draw};';

it.each([
  '(obj as any).draw=other;',
  '(obj!).draw=other;',
  '({draw:obj.draw}=other);',
  '[obj.draw]=other;',
  'for(obj.draw of table){}',
  'delete (obj as any).draw;',
  'const wrapper={obj};wrapper.obj.draw=other;',
  'Object.assign(obj,{draw:other});',
])('invalidates an object origin after %s', (write) => {
  const source = box + write + 'obj.draw()';
  expect(calls(source)).toEqual([]);
  expect(sites(source)).toContainEqual(
    expect.objectContaining({ state: 'UNKNOWN', column: source.lastIndexOf('draw') + 1 }),
  );
});

it.each([
  'use(obj.draw);',
  'const alias=obj.draw;',
  'if(!obj.draw) return;',
  'const copy={...obj};',
])('keeps the original call when reading a member via %s', (read) => {
  expect(calls(box + read + 'obj.draw()')).toMatchObject([{ symbol: 'draw', packageName: 'ink' }]);
});

it('does not silently recover a nested property through an alias after mutation', () => {
  const text =
    imported + 'const obj={ui:{draw}};const nested=obj.ui;nested.draw=other;obj.ui.draw()';
  expect(calls(text)).toHaveLength(0);
  expect(sites(text)).toContainEqual(expect.objectContaining({ quality: 'UNKNOWN' }));
});

it.each(["''", "'00'", "'0.0'", "'-0'", "' 0'", "'0x0'"])(
  'does not coerce a non-index array property %s into index 0',
  (key) => {
    expect(calls(imported + 'const a=[draw];a[' + key + ']()')).toEqual([]);
  },
);
it('keeps ordinary tuple indexes and literals', () => {
  expect(calls(imported + "const a=[draw];a[0]();a['0']()")).toHaveLength(2);
});

it.each([
  ["import('ink').then(({draw: render})=>render())", 'render'],
  ["import('ink').then(lib=>lib.draw())", 'draw'],
  ["import('ink').then(function({draw}) {draw()})", 'draw'],
  ["import('ink').then(({ui:{draw: render}})=>render())", 'render'],
  ["const pkg='ink';import(pkg).then(ns=>{const f=ns.draw;f()})", 'f'],
])('resolves a literal import continuation at the original call in %s', (source, token) => {
  const report = sites(source);
  expect(report.filter((s) => s.state === 'STATIC_CALL_OBSERVED')).toMatchObject([
    {
      packageName: 'ink',
      symbol: source.includes('ui:') ? 'ui.draw' : 'draw',
      line: 1,
      column: source.lastIndexOf(token + '()') + 1,
      quality: 'CONFIRMED_STATIC',
    },
  ]);
  expect(report.some((s) => s.state === 'UNKNOWN')).toBe(false);
});

it('follows a dynamic import of a local barrel to the actual dependency', () => {
  const report = semantic({
    'index.ts': "export {paint as draw} from '@scope/ink/render'",
    'view.ts': "import('./index.js').then(({draw})=>draw())",
  });
  expect(report.sites).toContainEqual(
    expect.objectContaining({
      file: 'view.ts',
      specifier: '@scope/ink/render',
      symbol: 'paint',
      state: 'STATIC_CALL_OBSERVED',
    }),
  );
});

it.each([
  'import(input).then(({draw})=>draw())',
  'promise.then(({draw})=>draw())',
  "import('ink').then(()=>0,({draw})=>draw())",
  "import('ink').then(({draw=other})=>draw())",
  "import('ink').then(({draw})=>{draw=other;draw()})",
  "import('ink').then(({draw})=>{function local(draw){draw()}})",
  "import('ink').then(ns=>{ns=other;ns.draw()})",
  "import('ink').then(({draw})=>()=>({draw:other}).draw())",
  "const p=import('ink');p.draw()",
])('does not claim a static import use for %s', (code) => {
  expect(calls(code)).toEqual([]);
});

it('retains the competing packages supplied to an injected function', () => {
  const result = sites(
    imported + "import {paint} from 'paper';function use(cb){cb()} use(draw);use(paint);use(draw)",
  );
  expect(
    result
      .filter((s) => s.code === 'MULTIPLE_ARGUMENTS')
      .map((s) => [s.packageName, s.symbol, s.quality]),
  ).toEqual([
    ['ink', 'draw', 'POSSIBLE'],
    ['paper', 'paint', 'POSSIBLE'],
  ]);
});
it('accounts for callers omitting an argument', () => {
  expect(sites(imported + 'function use(cb){cb?.()} use(draw);use()')).toContainEqual(
    expect.objectContaining({ symbol: 'draw', quality: 'POSSIBLE' }),
  );
});
it('maps signatures of overloaded functions to their implementation parameters', () => {
  const text = imported + 'function use(cb:()=>void):void;function use(cb:()=>void){cb()}use(draw)';
  expect(sites(text)).toContainEqual(
    expect.objectContaining({
      symbol: 'draw',
      quality: 'PROBABLE',
      state: 'UNKNOWN',
      column: text.indexOf('cb()') + 1,
    }),
  );
});
it('does not count a callback that was reassigned before the call as probable', () => {
  const text = imported + 'function use(cb){cb=other;cb()}use(draw)';
  expect(sites(text).some((x) => x.quality === 'PROBABLE')).toBe(false);
});
it('keeps subpath alternatives of one package distinct', () => {
  const r = sites(
    "import {draw} from 'ink/a';import {draw as d} from 'ink/b';function use(cb){cb()}use(draw);use(d)",
  );
  expect(r.filter((s) => s.quality === 'POSSIBLE').map((s) => s.specifier)).toEqual([
    'ink/a',
    'ink/b',
  ]);
});

it.each([
  'const {foo}=a;foo.draw=other;',
  'const b={...a};b.foo.draw=other;',
  'const [foo]=[a.foo];foo.draw=other;',
])('accounts for shared nested values in %s', (expression) => {
  const text = imported + 'const a={foo:{draw}};' + expression + 'a.foo.draw()';
  expect(calls(text)).toEqual([]);
  expect(sites(text)).toContainEqual(
    expect.objectContaining({ state: 'UNKNOWN', column: text.lastIndexOf('draw') + 1 }),
  );
});
it.each([
  'function use({fn}){fn()}use({fn:draw})',
  'function use({api:{fn:run}}){run()}use({api:{fn:draw}})',
  'function use([cb]){cb()}use([draw])',
])('maps an injected destructured parameter in %s', (code) => {
  expect(sites(imported + code)).toContainEqual(
    expect.objectContaining({ symbol: 'draw', quality: 'PROBABLE' }),
  );
});
it('invalidates writes through an injected object', () => {
  const text = imported + 'function use(arg){arg.fn=other;arg.fn()}use({fn:draw})';
  expect(sites(text).filter((s) => s.column === text.indexOf('fn()') + 1)).toMatchObject([
    { quality: 'UNKNOWN' },
  ]);
});
it('does not treat two matching symbols from separate package entries as one export', () => {
  const text =
    "import * as p from 'ink/a';import * as q from 'ink/b'; const f = enabled ? p.draw : q.draw; f()";
  expect(calls(text)).toEqual([]);
  expect(sites(text)).toContainEqual(
    expect.objectContaining({ quality: 'UNKNOWN', column: text.lastIndexOf('f()') + 1 }),
  );
});
it('includes a reference-only import continuation and never invents an execution', () => {
  const text = "import('ink').then(({draw})=>register(draw))";
  expect(calls(text)).toEqual([]);
  expect(sites(text)).toContainEqual(
    expect.objectContaining({
      state: 'REFERENCED',
      symbol: 'draw',
      packageName: 'ink',
      column: text.lastIndexOf('draw') + 1,
    }),
  );
});
it('retains opaque overwrites from spreads and computed keys as unknown', () => {
  for (const literal of ['{...base,...unknown}', '{...base,[key]:String}']) {
    const text = imported + 'const base={draw};const copy=' + literal + ';copy.draw()';
    expect(calls(text)).toEqual([]);
    expect(sites(text)).toContainEqual(
      expect.objectContaining({ state: 'UNKNOWN', column: text.lastIndexOf('draw') + 1 }),
    );
  }
});

it.each([
  "const p='dr'; const key=p+'aw';lib[key]()",
  "const p='dr';lib[`${p}aw`]()",
  "const first='d'; const key=`${first}ra`;lib[`${key}w`]()",
  "const n='draw';const {[n]:fn}=lib;fn()",
  "const k='draw'; const {[k]:call}={draw:lib.draw};call()",
  "lib[('dr' as const)+('aw' as const)]()",
])('propagates bounded constant keys in %s', (expr) => {
  const source = "import * as lib from 'ink';" + expr;
  expect(calls(source)).toMatchObject([{ symbol: 'draw', packageName: 'ink' }]);
});
it('does not equate addition and concatenation when resolving a key', () => {
  const source = "import * as lib from 'ink';const a=1;const b=2;lib[`item${a+b}`]();";
  expect(calls(source).some((s) => s.symbol === 'item12')).toBe(false);
});
it.each([
  'const p=read();lib[`${p}aw`]()',
  'const p=p;lib[`${p}aw`]()',
  "let p='dr';p=read();lib[`${p}aw`]()",
])('leaves a nonconstant key unresolved in %s', (expr) => {
  const source = "import * as lib from 'ink';" + expr;
  expect(calls(source)).toEqual([]);
  expect(sites(source)).toContainEqual(expect.objectContaining({ state: 'UNKNOWN' }));
});
it('does not count the parameter declaration of a continuation as a reference', () => {
  const refs = sites("import('ink').then(({draw})=>other())");
  expect(refs.filter((s) => s.state === 'REFERENCED')).toEqual([]);
});

it.each([
  'const {panel:{draw:tool}}=tools;tool()',
  'const {panel}=tools;panel.draw()',
  'const a=tools.panel;const b=a;b.draw()',
  'const alias=tools;alias.panel.draw()',
  'const copy={...tools};copy.panel.draw()',
  'const list=[tools.panel.draw];list[0]()',
])('keeps a read-only local path through %s', (expr) => {
  const source = imported + 'const tools={panel:{draw}};draw();' + expr;
  const observed = calls(source);
  expect(observed.map((s) => s.symbol)).toEqual(['draw', 'draw']);
  expect(observed.map((s) => s.column)).toEqual([
    source.indexOf('draw();') + 1,
    source.endsWith('tool()')
      ? source.lastIndexOf('tool()') + 1
      : source.endsWith('[0]()')
        ? source.lastIndexOf('0') + 1
        : source.lastIndexOf('draw()') + 1,
  ]);
});

it.each([
  'const {panel}=tools;const b=panel;b.draw=other;',
  'const a=tools.panel;const b=a;send(b);',
  'const copy={...tools};send(copy);',
  'const {panel}=tools;const b=panel;send(b);',
  'const a=tools;const alias=a;alias.panel.draw=other;',
])('propagates actual escapes and writes to the original path through %s', (expr) => {
  const source = imported + 'const tools={panel:{draw}};' + expr + 'tools.panel.draw()';
  expect(calls(source)).toHaveLength(0);
  expect(sites(source)).toContainEqual(
    expect.objectContaining({ state: 'UNKNOWN', column: source.lastIndexOf('draw()') + 1 }),
  );
});

it('invalidates an exported table when a consumer writes through an alias', () => {
  const input = {
    'api.ts': imported + 'export const tools={draw}',
    'change.ts': "import {tools as mutable} from './api';mutable.draw=local",
    'view.ts': "import {tools} from './api';tools.draw()",
  };
  const report = semantic(input);
  expect(report.sites.filter((s) => s.state === 'STATIC_CALL_OBSERVED')).toEqual([]);
  expect(report.sites).toContainEqual(
    expect.objectContaining({ file: 'view.ts', quality: 'UNKNOWN' }),
  );
});

it.each(['let', 'var', 'const'])(
  'keeps the JavaScript declaration behind a %s require alias',
  (keyword) => {
    const result = semantic({
      'view.js': keyword + " painter = require('ink');if(painter.enabled) painter.draw()",
    });
    expect(result.sites.filter((s) => s.state === 'REFERENCED')).toMatchObject([
      { symbol: 'enabled', quality: 'CONFIRMED_STATIC' },
    ]);
    expect(result.sites.filter((s) => s.state === 'STATIC_CALL_OBSERVED')).toMatchObject([
      { symbol: 'draw', quality: 'CONFIRMED_STATIC' },
    ]);
  },
);
it.each(['let', 'var', 'const'])(
  'traces unmodified %s CommonJS destructures, aliases and members',
  (keyword) => {
    const result = semantic({
      'view.js':
        keyword +
        " {Shape,render:draw} = require('ink/web'); const ready=!!Shape;new Shape();draw();Shape.create();",
    });
    expect(result.sites.filter((s) => s.state === 'REFERENCED')).toMatchObject([
      { symbol: 'Shape', specifier: 'ink/web' },
    ]);
    expect(
      result.sites.filter((s) => s.state === 'STATIC_CALL_OBSERVED').map((s) => [s.symbol, s.kind]),
    ).toEqual([
      ['Shape', 'construct'],
      ['render', 'call'],
      ['Shape.create', 'call'],
    ]);
  },
);
it.each([
  "let app=require('ink');app=other;app.draw()",
  "let {draw}=require('ink');draw=other;draw()",
  "let {draw}=require('ink');function replace(){draw=other};draw()",
  "let {draw}=require('ink');({draw}=other);draw()",
  "let {draw=other}=require('ink');draw()",
  "let {...app}=require('ink');app.draw()",
  "let app=require('ink');app.draw=other;app.draw()",
  "const app=require('ink');app.draw=other;app.draw()",
  "let {app}=require('ink');app.draw=other;app.draw()",
  "let app=require('ink');send(app);app.draw()",
  "let app=require('ink');let alias=app;alias.draw=other;app.draw()",
  "function require(){return other}; let app=require('ink');app.draw()",
  "var app=require('ink');var app=other;app.draw()",
])('does not trust a conflicting CommonJS origin in %s', (text) => {
  const r = semantic({ 'view.js': text });
  expect(
    r.sites.filter((s) => s.packageName === 'ink' && s.state === 'STATIC_CALL_OBSERVED'),
  ).toEqual([]);
});

it.each([
  'const a=choose ? obj : other; a.draw=other;',
  'const a=obj || other; a.draw=other;',
  'send(choose ? obj : other);',
  'send(other ?? obj);',
  '(choose ? obj : other).draw=other;',
  '(other, obj).draw=other;',
  'const a=(noop(),obj); a.draw=other;',
  'const a=enabled && obj; a.draw=other;',
  'let a;a ||= obj; a.draw=other;',
  'const a=await obj; a.draw=other;',
  'function use(o=obj){o.draw=other} use();',
  'const {o=obj}=get();o.draw=other;',
  'consume(<Card object={obj}/>);',
  'class User { field=obj }; new User().field.draw=other;',
  'function* values(){yield obj}',
  'try{throw obj}catch(o){o.draw=other}',
  'tag`value: ${obj}`;',
])('tracks potential writes through the value-producing branch in %s', (code) => {
  const report = semantic({ 'app.tsx': box + code + '\nobj.draw()' });
  expect(report.sites.filter((s) => s.line === 2)).toEqual([
    expect.objectContaining({ state: 'UNKNOWN', quality: 'UNKNOWN', code: 'WRITE_OR_ESCAPE' }),
  ]);
});

it.each([
  'send(obj ? 1 : 0);',
  'const p=(obj,other);p.draw=other;',
  'const unused = obj && obj.draw;',
  'const f=active ? obj : other;const g=f.draw;',
  'const x = await obj.draw;',
  'if(obj&&obj.draw){}',
  'const message=`name: ${obj}`;',
  'const x = { draw: obj.draw };x.draw=other;',
])('preserves uses when no alias writes the selected member in %s', (code) => {
  expect(calls(box + code + 'obj.draw()')).toMatchObject([{ symbol: 'draw' }]);
});

it.each([
  "import {draw} from 'ink';draw=other;draw()",
  "import {draw} from 'ink';[draw]=other;draw()",
  "import {draw} from 'ink';const f=draw;f=other;f()",
  "import ink from 'ink';ink.draw=other;ink.draw()",
  "import {tools} from 'ink';const alias=tools;alias.draw=other;tools.draw()",
  "import {tools} from 'ink';send(tools);tools.draw()",
])('downgrades contradictory writes even when checker sites already exist in %s', (code) => {
  expect(calls(code)).toEqual([]);
  expect(sites(code)).toContainEqual(
    expect.objectContaining({
      state: 'UNKNOWN',
      quality: 'UNKNOWN',
      column: code.lastIndexOf(code.endsWith('f()') ? 'f()' : 'draw()') + 1,
    }),
  );
});

it.each([
  "const p=import('ink');p.then(ns=>ns.draw())",
  "const p=import('ink');p['then'](ns=>ns.draw())",
  "const p=import('ink');const q=p;q.then(({draw})=>draw())",
  "const p=(import('ink') as Promise<any>);(p!).then(({draw: f})=>f())",
  "const p=import('ink');p.then(ns=>ns.draw());p.catch(report)",
])('resolves a stable dynamic import promise in %s', (code) => {
  expect(calls(code)).toMatchObject([
    { packageName: 'ink', symbol: 'draw', code: 'IMPORT_CONTINUATION' },
  ]);
});

it.each([
  "let p=import('ink');p=other;p.then(ns=>ns.draw())",
  "const p=import('ink');p.then=other;p.then(ns=>ns.draw())",
  "const p=import('ink');const q=p;q.then=other;p.then(ns=>ns.draw())",
  "const p=import('ink');send(p);p.then(ns=>ns.draw())",
  'const p=import(name);p.then(ns=>ns.draw())',
  "const p=import('ink').then(mod=>other);p.then(ns=>ns.draw())",
  "const p=import('ink');p.then(null,ns=>ns.draw())",
])('preserves uncertainty around changed promises and rejection handlers in %s', (code) => {
  expect(calls(code)).toEqual([]);
});

it('preserves direct namespace bindings passed through containers but not their nested mutable objects', () => {
  const text =
    "import * as p from 'ink';const box=[p];send(p);p.draw();box[0].draw();p.tools.draw();";
  expect(calls(text).map((s) => s.symbol)).toEqual(['draw', 'draw']);
  expect(sites(text)).toContainEqual(
    expect.objectContaining({ state: 'UNKNOWN', symbol: 'tools.draw', code: 'WRITE_OR_ESCAPE' }),
  );
});
it('keeps contradictory explicit namespace assignments uncertain', () => {
  const text = "import * as p from 'ink';p.draw=other;p.draw()";
  expect(calls(text)).toEqual([]);
  expect(sites(text)).toContainEqual(expect.objectContaining({ code: 'WRITE_OR_ESCAPE' }));
});

it.each(['Boolean(obj)', 'Boolean(ready && obj)', 'Array.isArray(obj)', 'Object.is(other, obj)'])(
  'allows identity or boolean checks via unshadowed %s',
  (expr) => {
    expect(calls(box + expr + ';obj.draw()')).toMatchObject([{ symbol: 'draw' }]);
  },
);
it.each(['Boolean', 'Array', 'Object'])(
  'still invalidates calls after a locally bound %s operation',
  (name) => {
    const op =
      name === 'Boolean'
        ? 'Boolean(obj)'
        : name === 'Array'
          ? 'Array.isArray(obj)'
          : 'Object.is(other,obj)';
    expect(calls(box + 'const ' + name + '=custom;' + op + ';obj.draw()')).toEqual([]);
  },
);
