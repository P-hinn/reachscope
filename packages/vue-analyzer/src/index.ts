import { parse as parseSfc } from '@vue/compiler-sfc';
import {
  parse as parseDom,
  NodeTypes,
  ElementTypes,
  type ExpressionNode,
  type TemplateChildNode,
  type DirectiveNode,
} from '@vue/compiler-dom';
import { messageOf, type Diagnostic } from '@reachscope/shared';
import {
  analyzeFiles,
  lineStarts,
  location,
  type Projection,
} from '@reachscope/typescript-analyzer';
import { SourceMap, loopRange } from './mapping.js';
export { SourceMap as ProjectionMap };
import { componentScope } from './scope.js';

const builtins = new Set([
  'component',
  'slot',
  'template',
  'transition',
  'transition-group',
  'keep-alive',
  'teleport',
  'suspense',
  'Transition',
  'TransitionGroup',
  'KeepAlive',
  'Teleport',
  'Suspense',
]);

function componentName(tag: string, known: Set<string>) {
  const camel = tag.replace(/-([a-z])/g, (_match: string, letter: string) => letter.toUpperCase());
  const pascal = camel.charAt(0).toUpperCase() + camel.slice(1);
  return [tag, camel, pascal].find((id) => known.has(id.split('.')[0] ?? '')) ?? pascal;
}

/** Project both script blocks and scoped template fragments into a private compiler input. */
export function projectVue(file: string, source: string, extended = true): Projection {
  const output = new SourceMap();
  const diagnostics: Diagnostic[] = [];
  const lines = lineStarts(source);
  const warn = (offset: number, code: string, message: string) =>
    diagnostics.push({ ...location(file, lines, offset), code, message });
  const parsed = parseSfc(source, { filename: file, sourceMap: false });
  const invalid = new Set<number>();
  for (const error of parsed.errors) {
    const offset = typeof error === 'object' && 'loc' in error ? error.loc?.start.offset : 0;
    if (offset !== undefined) invalid.add(offset);
    warn(offset ?? 0, 'VUE_SFC', messageOf(error));
  }
  const { script, scriptSetup, template } = parsed.descriptor;
  const jsx = [script, scriptSetup].some((s) => s?.lang === 'tsx' || s?.lang === 'jsx');
  function scriptSource(block: typeof script) {
    if (!block) return '';
    if (block.src || (block.lang && !['ts', 'tsx', 'js', 'jsx'].includes(block.lang))) {
      warn(
        block.loc.start.offset,
        'VUE_SCRIPT',
        'External or preprocessed script is not projected.',
      );
      return '';
    }
    output.add(block.content, block.loc.start.offset, 'vue-script');
    output.raw('\n;\n');
    return block.content;
  }
  const regular = scriptSource(script);
  const setup = scriptSource(scriptSetup);
  const scope = componentScope(regular, setup, jsx, extended);
  for (const reason of scope.unsupported)
    warn(script?.loc.start.offset ?? 0, 'VUE_OPTIONS', reason);
  const result = (): Projection => ({
    text: output.text,
    map: (offset) => output.locate(offset),
    diagnostics,
    jsx,
    hiddenBindings: scope.hidden,
  });
  if (!template) return result();
  const base = template.loc.start.offset;
  if (template.src || (template.lang && template.lang !== 'html')) {
    warn(
      base,
      'VUE_TEMPLATE',
      'External or preprocessed templates require a separate source mapping.',
    );
    return result();
  }

  const tree = parseDom(template.content, {
    onError: (error) => warn(base + (error.loc?.start.offset ?? 0), 'VUE_DOM', error.message),
  });
  output.raw(scope.prelude);
  function expression(expr: ExpressionNode | undefined, event = false, loop?: ExpressionNode) {
    if (!expr) return;
    if (invalid.has(base + expr.loc.start.offset)) return;
    if (expr.type !== NodeTypes.SIMPLE_EXPRESSION) {
      warn(base + expr.loc.start.offset, 'VUE_EXPRESSION', 'Compound expression is not mapped.');
      return;
    }
    if (!expr.content.trim()) return;
    let offset = expr.loc.start.offset;
    let raw = expr.loc.source;
    if (loop?.type === NodeTypes.SIMPLE_EXPRESSION) {
      const range = loopRange(loop.loc.source, loop.content, expr.content);
      if (!range) {
        warn(base + loop.loc.start.offset, 'VUE_FOR', 'Loop source cannot be mapped.');
        return;
      }
      offset = loop.loc.start.offset + range.offset;
      raw = range.raw;
    }
    output.raw(event ? '\n;(($event)=>{\n' : '\n;void (\n');
    output.add(expr.content, base + offset, 'vue-template', raw);
    output.raw(event ? '\n});\n' : '\n);\n');
  }
  function binding(expr: ExpressionNode | undefined) {
    if (!expr || expr.type !== NodeTypes.SIMPLE_EXPRESSION) return;
    // Compiler-only declarations prevent loop and slot locals from resolving as imports.
    output.raw('let ' + expr.content + ' = {} as unknown;\n');
  }
  function visit(node: TemplateChildNode) {
    if (node.type === NodeTypes.INTERPOLATION) {
      expression(node.content);
      return;
    }
    if (node.type !== NodeTypes.ELEMENT) return;
    const directives = node.props.filter(
      (prop): prop is DirectiveNode => prop.type === NodeTypes.DIRECTIVE,
    );
    if (node.props.some((p) => p.type === NodeTypes.ATTRIBUTE && p.name === 'v-pre')) return;
    const loop = directives.find((p) => p.name === 'for');
    const slot = directives.find((p) => p.name === 'slot');
    // v-if takes precedence over v-for on the same element.
    for (const prop of directives)
      if (prop.name === 'if' || prop.name === 'else-if') expression(prop.exp);
    if (loop) {
      const vars = loop.forParseResult;
      if (!vars) {
        warn(
          base + loop.loc.start.offset,
          'VUE_FOR',
          'Unresolved loop scope. Descendants skipped.',
        );
        return;
      }
      expression(vars.source, false, loop.exp);
      output.raw('{\n');
      binding(vars.value);
      binding(vars.key);
      binding(vars.index);
    }
    if (node.tagType === ElementTypes.COMPONENT && !builtins.has(node.tag)) {
      const name = componentName(node.tag, scope.visible);
      if (/^[$_\p{ID_Start}][$.\p{ID_Continue}]*$/u.test(name)) {
        output.raw(';void ');
        output.add(name, base + node.loc.start.offset + 1, 'vue-template', node.tag, true);
        output.raw(';\n');
      } else
        warn(
          base + node.loc.start.offset,
          'VUE_COMPONENT',
          'Component name is not statically resolvable.',
        );
    }
    if (node.tag === 'component')
      warn(
        base + node.loc.start.offset,
        'VUE_DYNAMIC_COMPONENT',
        'Dynamic component selection is not inferred.',
      );
    for (const prop of directives) {
      if (prop.arg && !(prop.arg.type === NodeTypes.SIMPLE_EXPRESSION && prop.arg.isStatic))
        expression(prop.arg);
      if (['for', 'slot', 'if', 'else-if'].includes(prop.name)) continue;
      if (prop.exp) expression(prop.exp, prop.name === 'on');
      else if (
        prop.name === 'bind' &&
        prop.arg?.type === NodeTypes.SIMPLE_EXPRESSION &&
        prop.arg.isStatic
      ) {
        const name = prop.arg.content.replace(/-([a-z])/g, (_m: string, c: string) =>
          c.toUpperCase(),
        );
        output.raw(';void ');
        output.add(name, base + prop.arg.loc.start.offset, 'vue-template');
        output.raw(';\n');
      }
    }
    if (slot) {
      output.raw('{\n');
      binding(slot.exp);
    }
    node.children.forEach(visit);
    if (slot) output.raw('}\n');
    if (loop) output.raw('}\n');
  }
  tree.children.forEach(visit);
  output.raw('}\n');
  return result();
}

/** Convenience API for a single SFC. Use core.analyzeProject for multi-file resolution. */
export function analyzeVue(source: string, file = 'Component.vue') {
  return analyzeFiles({ [file]: source }, { projectVue });
}
