import { join } from 'node:path';
import { workerData } from 'node:worker_threads';
import { importOsv } from '@reachscope/advisory-importer';
import { AdvisoryDatabase } from '../dist/index.js';

const {
  dir,
  id,
  count,
  arrivals,
}: {
  dir: string;
  id: number;
  count: number;
  arrivals: Int32Array;
} = workerData;
const batch = importOsv({ id: 'TEST-' + id });
for (let round = 0; round < arrivals.length; round++) {
  if (Atomics.add(arrivals, round, 1) + 1 === count) Atomics.notify(arrivals, round);
  for (;;) {
    const seen = Atomics.load(arrivals, round);
    if (seen === count) break;
    if (Atomics.wait(arrivals, round, seen, 10_000) === 'timed-out')
      throw new Error('Other test writers did not reach round ' + round);
  }
  using db = new AdvisoryDatabase(join(dir, round + '.db'));
  if (db.importWithStats(batch).inserted !== 1) throw new Error('Missing import in round ' + round);
}
