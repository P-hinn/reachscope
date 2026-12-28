import { decodeHTML } from 'entities';
import type { MappedOffset } from '@reachscope/typescript-analyzer';

interface Span {
  start: number;
  end: number;
  source: number;
  method: MappedOffset['method'];
  component: boolean;
  offsets?: number[];
}

/** Index UTF-16 code units after the template parser decodes character references. */
function align(raw: string, decoded: string): number[] | undefined {
  if (raw === decoded) return;
  const offsets: number[] = [];
  let i = 0;
  while (i < raw.length) {
    const entity =
      raw[i] === '&'
        ? /^&(?:#[xX][\da-fA-F]+|#\d+|[a-zA-Z][a-zA-Z0-9]+);/.exec(raw.slice(i))?.[0]
        : undefined;
    const value = entity && decodeHTML(entity);
    if (entity && value && value !== entity && decoded.startsWith(value, offsets.length)) {
      for (let j = 0; j < value.length; j++) offsets.push(i);
      i += entity.length;
    } else offsets.push(i++);
  }
  return offsets;
}

export class SourceMap {
  text = '';
  readonly #spans: Span[] = [];
  raw(text: string) {
    this.text += text;
  }
  add(text: string, source: number, method: MappedOffset['method'], raw = text, component = false) {
    const start = this.text.length;
    this.text += text;
    const offsets = component ? undefined : align(raw, text);
    this.#spans.push({
      start,
      end: this.text.length,
      source,
      method,
      component,
      ...(offsets ? { offsets } : {}),
    });
  }
  locate(offset: number): MappedOffset | undefined {
    let lo = 0,
      hi = this.#spans.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      const span = this.#spans[mid];
      if (!span) return;
      if (offset < span.start) hi = mid;
      else if (offset >= span.end) lo = mid + 1;
      else {
        const delta = offset - span.start;
        return {
          offset: span.source + (span.component ? 0 : (span.offsets?.[delta] ?? delta)),
          method: span.method,
          component: span.component,
        };
      }
    }
  }
}
