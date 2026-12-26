export const UNKNOWN = 'UNKNOWN' as const;
export type Unknown = typeof UNKNOWN;

export function compareText(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Stable object key order. Preserve array order, including OSV range events. */
export function canonicalJson(value: unknown): string {
  const serialized = JSON.stringify(value, (_key, item: unknown) =>
    item !== null && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.entries(item).sort(([a], [b]) => compareText(a, b)))
      : item,
  );
  if (serialized === undefined) throw new TypeError('Expected JSON data');
  return serialized;
}

export function pointerPart(key: string): string {
  return key.replaceAll('~', '~0').replaceAll('/', '~1');
}

export function leafPaths(value: unknown, path = ''): string[] {
  if (value === null || typeof value !== 'object' || Object.keys(value).length === 0) return [path];
  return Object.entries(value).flatMap(([key, child]) =>
    leafPaths(child, path + '/' + pointerPart(key)),
  );
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
