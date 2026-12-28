import { UNKNOWN, type Advisory } from '@reachscope/shared';
export function identity(record: Advisory): string {
  return record.advisoryId + '\0' + record.packageName;
}

// Keep sub-millisecond OSV precision and compare instants, including timezone
// offsets that move a four-digit input year past either end of the UTC range.
interface Instant {
  seconds: number;
  fraction: string;
}
function instant(value: string): Instant {
  const seconds = Math.floor(Date.parse(value) / 1000);
  if (!Number.isFinite(seconds)) throw new Error('Invalid advisory timestamp');
  const fraction = value.match(/\.(\d+)/)?.[1] ?? '';
  return { seconds, fraction: fraction.replace(/0+$/, '') };
}
function compare(a: Instant, b: Instant | undefined) {
  if (!b) return 1;
  return (
    a.seconds - b.seconds || (a.fraction === b.fraction ? 0 : a.fraction > b.fraction ? 1 : -1)
  );
}

/** Count current rows in one identity group using only the indexed timestamps. */
export function currentCount(timestamps: string[]): number {
  let latest: Instant | undefined,
    ties = 0,
    undated = 0;
  for (const value of timestamps) {
    if (value === UNKNOWN) {
      undated++;
      continue;
    }
    const key = instant(value);
    const order = compare(key, latest);
    if (order > 0) {
      latest = key;
      ties = 1;
    } else if (order === 0) ties++;
  }
  return undated + ties;
}

export function currentRecords(history: Advisory[]): Advisory[] {
  const latest = new Map<string, Instant>();
  const stamps = history.map((record) => {
    if (record.modified === UNKNOWN) return;
    const key = identity(record);
    const stamp = instant(record.modified);
    if (compare(stamp, latest.get(key)) > 0) latest.set(key, stamp);
    return stamp;
  });
  // Unknown timestamps cannot safely be superseded. Preserve every tie.
  return history.filter((record, i) => {
    const stamp = stamps[i];
    return !stamp || compare(stamp, latest.get(identity(record))) === 0;
  });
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
