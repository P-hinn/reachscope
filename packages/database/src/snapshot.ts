import { UNKNOWN, type Advisory } from '@reachscope/shared';
export function identity(record: Advisory): string {
  return record.advisoryId + '\0' + record.packageName;
}

// Keep sub-millisecond OSV precision and compare instants, including timezone offsets.
function orderKey(value: string): string {
  if (value === UNKNOWN) return '';
  const seconds = new Date(value).toISOString().slice(0, 19);
  const fraction = value.match(/\.(\d+)/)?.[1] ?? '';
  return seconds + '.' + fraction.replace(/0+$/, '');
}

/** Count current rows in one identity group using only the indexed timestamps. */
export function currentCount(timestamps: string[]): number {
  let latest = '',
    ties = 0,
    undated = 0;
  for (const value of timestamps) {
    if (value === UNKNOWN) {
      undated++;
      continue;
    }
    const key = orderKey(value);
    if (key > latest) {
      latest = key;
      ties = 1;
    } else if (key === latest) ties++;
  }
  return undated + ties;
}

export function currentRecords(history: Advisory[]): Advisory[] {
  const latest = new Map<string, string>();
  for (const record of history) {
    const key = identity(record);
    const stamp = orderKey(record.modified);
    if (stamp > (latest.get(key) ?? '')) latest.set(key, stamp);
  }
  // Unknown timestamps cannot safely be superseded. Preserve every tie.
  return history.filter(
    (record) =>
      record.modified === UNKNOWN || orderKey(record.modified) === latest.get(identity(record)),
  );
}

export function conflicts(records: Advisory[]): Set<string> {
  const seen = new Set<string>();
  const result = new Set<string>();
  for (const record of records) {
    const key = identity(record);
    if (seen.has(key) || record.verification === 'CONFLICT') result.add(key);
    seen.add(key);
  }
  return result;
}
