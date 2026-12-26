import { advisorySchema, type Advisory } from '@reachscope/shared';
import { importOsv, type SourceInfo } from './osv.js';
export * from './osv.js';

export function importRecords(input: unknown, info: SourceInfo = {}): Advisory[] {
  const items: unknown[] = Array.isArray(input) ? input : [input];
  return items.flatMap((item) =>
    item && typeof item === 'object' && 'schemaVersion' in item
      ? [advisorySchema.parse(item)]
      : importOsv(item, info),
  );
}

/** Explicit opt-in. Only an advisory ID is sent to OSV. No redirects or project inputs. */
export async function fetchOsv(
  id: string,
  info: Omit<SourceInfo, 'source'> = {},
): Promise<Advisory[]> {
  if (!/^[A-Za-z0-9][A-Za-z0-9._:-]{1,149}$/.test(id)) throw new Error('Expected an OSV ID');
  const source = 'https://api.osv.dev/v1/vulns/' + encodeURIComponent(id);
  const response = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(20000) });
  if (!response.ok) throw new Error(`OSV returned HTTP ${response.status} for ${id}`);
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object' || !('id' in data) || data.id !== id)
    throw new Error('OSV returned an unexpected identifier');
  return importOsv(data, { ...info, source });
}
