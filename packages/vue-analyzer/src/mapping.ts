import { DecodingMode, EntityDecoder, htmlDecodeTree } from 'entities/decode';
import type { MappedOffset } from '@reachscope/typescript-analyzer';

interface Span {
  start: number;
  end: number;
  source: number;
  method: MappedOffset['method'];
  component: boolean;
  offsets?: number[];
}

// A directive attribute and an interpolation can decode the same legacy
// entity differently. Keep only a map that reproduces the compiler's text.
function decodedOffsets(raw: string, decoded: string, mode: DecodingMode) {
  const offsets: number[] = [];
  let value = '';
  const decoder = new EntityDecoder(htmlDecodeTree, (cp) => {
    value += String.fromCodePoint(cp);
  });
  for (let i = 0; i < raw.length;) {
    if (raw[i] === '&') {
      value = '';
      decoder.startEntity(mode);
      const n = decoder.write(raw, i + 1);
      const consumed = n < 0 ? decoder.end() : n;
      if (consumed > 0) {
        if (!decoded.startsWith(value, offsets.length)) return;
        for (let j = 0; j < value.length; j++) offsets.push(i);
        i += consumed;
        continue;
      }
    }
    if (raw[i] !== decoded[offsets.length]) return;
    offsets.push(i++);
  }
  if (offsets.length === decoded.length) return offsets;
}

/** Vue slices the right side of a loop in decoded units. Recover the raw slice
 * from the complete directive, including any entities in its binding pattern. */
export function loopRange(raw: string, decoded: string, expression: string) {
  const start = decoded.lastIndexOf(expression);
  if (start < 0) return;
  const end = start + expression.length;
  if (raw === decoded) return { offset: start, raw: expression };
  const offsets = decodedOffsets(raw, decoded, DecodingMode.Attribute);
  const offset = offsets?.[start];
  if (!offsets || offset === undefined) return;
  return { offset, raw: raw.slice(offset, offsets[end] ?? raw.length) };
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
    const offsets =
      component || raw === text
        ? undefined
        : (decodedOffsets(raw, text, DecodingMode.Attribute) ??
          decodedOffsets(raw, text, DecodingMode.Legacy));
    if (!component && raw !== text && !offsets) return;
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
