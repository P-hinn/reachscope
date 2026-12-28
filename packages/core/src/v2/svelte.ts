import type { Diagnostic } from '@reachscope/shared';
import { ProjectionMap } from '@reachscope/vue-analyzer';
import type { Projection } from '@reachscope/typescript-analyzer';

// A conditional introduces no binding. Reject the entire template when a
// different scope, malformed branch or nested JS literal needs a real parser.
function expressions(markup: string) {
  const regions: { offset: number; text: string }[] = [];
  const seenElse: boolean[] = [];
  if (/\blet:|<script\b/i.test(markup)) return;
  for (const token of markup.matchAll(/\{([^{}]*)\}|[{}]/g)) {
    const raw = token[1];
    if (raw === undefined) return;
    const value = raw.trimStart();
    let text = value;
    if (/^#if\s/.test(value)) {
      seenElse.push(false);
      text = value.slice(3);
    } else if (/^:else\s+if\s/.test(value)) {
      if (seenElse.at(-1) !== false) return;
      text = value.replace(/^:else\s+if/, '');
    } else if (value.trimEnd() === ':else') {
      if (seenElse.at(-1) !== false) return;
      seenElse[seenElse.length - 1] = true;
      continue;
    } else if (value.trimEnd() === '/if') {
      if (seenElse.pop() === undefined) return;
      continue;
    } else if (/^[#:@/]/.test(value)) return;
    if (!text.trim()) return;
    regions.push({ offset: token.index + 1 + raw.length - text.length, text });
  }
  if (!seenElse.length) return regions;
}

/** Bounded, read-only Svelte projection for scripts and simple template expressions. */
export function projectSvelte(file: string, source: string): Projection {
  const diagnostics: Diagnostic[] = [];
  const output = new ProjectionMap();
  let incomplete = false;
  let scripts = 0;
  // Match in source order so an HTML comment or style consumes any script-like
  // text inside it, but a comment-like string inside a script stays intact.
  const markup = source.replace(
    /<!--[\s\S]*?(?:-->|$)|<style\b[^>]*>[\s\S]*?(?:<\/style\s*>|$)|<script\b[^>]*>([\s\S]*?)(?:<\/script\s*>|$)/gi,
    (whole: string, body: string | undefined, offset: number) => {
      if (body !== undefined && /<\/script\s*>$/i.test(whole)) {
        scripts++;
        const start = whole.indexOf('>') + 1;
        if (/\s(?:context|module|src)\b/i.test(whole.slice(0, start))) incomplete = true;
        output.add(body, offset + start, 'vue-script');
        output.raw('\n;\n');
      } else if (whole.startsWith('<!--') ? !whole.endsWith('-->') : !/<\/style\s*>$/i.test(whole))
        incomplete = true;
      return ' '.repeat(whole.length);
    },
  );
  const regions = !incomplete && scripts <= 1 && expressions(markup);
  if (!regions) {
    diagnostics.push({
      file,
      line: 1,
      column: 1,
      code: 'SVELTE_SCOPE',
      message: 'Unsupported or incomplete block, directive or script scope. Template omitted.',
    });
  } else {
    for (const { text, offset } of regions) {
      output.raw('\n;(');
      output.add(text, offset, 'vue-template');
      output.raw(');');
    }
  }
  return { text: output.text, diagnostics, map: (offset) => output.locate(offset) };
}
