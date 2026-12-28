import semver from 'semver';
import { UNKNOWN, type Affected, type RangeEvent } from '@reachscope/shared';

export type Overlap = 'OVERLAP' | 'DISJOINT' | typeof UNKNOWN;

function bounds(events: RangeEvent[]): string[] | undefined {
  const ranges: string[] = [];
  let lower: string | undefined;
  let previous: string | undefined;
  for (const event of events) {
    if ('limit' in event) return;
    const version =
      'introduced' in event
        ? event.introduced
        : 'fixed' in event
          ? event.fixed
          : event.last_affected;
    const start = 'introduced' in event;
    if (start && version === '0' && lower === undefined && !previous) {
      lower = '';
      continue;
    }
    if (
      !semver.valid(version) ||
      semver.prerelease(version) ||
      (previous && semver.gt(previous, version))
    )
      return;
    previous = version;
    if (start) {
      if (lower !== undefined) return;
      lower = '>=' + version;
    } else {
      if (lower === undefined) return;
      ranges.push((lower + ('fixed' in event ? ' <' : ' <=') + version).trim());
      lower = undefined;
    }
  }
  if (lower !== undefined) ranges.push(lower || '*');
  return ranges;
}

/** Conservative comparison of declarations to explicit versions and simple SEMVER intervals. */
export function compareRange(declaration: string, affected: Affected[]): Overlap {
  const raw = declaration.replace(/^npm:(?:@[^/]+\/)?[^@]+@/, '');
  if (!affected.length || !raw.trim() || /\d-[0-9A-Za-z]/.test(raw)) return UNKNOWN;
  let declared: semver.Range;
  try {
    declared = new semver.Range(raw);
  } catch {
    return UNKNOWN;
  }
  let minima: semver.SemVer[] | undefined;
  let inconclusive = false;
  for (const part of affected) {
    if (part.versions !== UNKNOWN) {
      for (const version of part.versions) {
        if (!semver.valid(version) || semver.prerelease(version)) inconclusive = true;
        else if (declared.test(version)) return 'OVERLAP';
      }
    }
    if (part.ranges === UNKNOWN) {
      if (part.versions === UNKNOWN) inconclusive = true;
      continue;
    }
    for (const range of part.ranges) {
      const intervals = range.type === 'SEMVER' ? bounds(range.events) : undefined;
      if (!intervals?.length) {
        inconclusive = true;
        continue;
      }
      // A stable intersection contains the lower endpoint of one of its
      // operands. Check an actual version, distributing the declaration over
      // OR clauses. Pairwise comparator overlap can straddle two adjacent
      // patches without admitting any stable release between them.
      minima ??= declared.set.flatMap((clause) => {
        const minimum = semver.minVersion(clause.map((c) => c.value).join(' '));
        return minimum && !minimum.prerelease.length ? [minimum] : [];
      });
      for (const interval of intervals) {
        const first = semver.minVersion(interval);
        if (!first || first.prerelease.length) {
          inconclusive = true;
          continue;
        }
        if (declared.test(first) || minima.some((v) => semver.satisfies(v, interval)))
          return 'OVERLAP';
      }
    }
  }
  return inconclusive ? UNKNOWN : 'DISJOINT';
}
