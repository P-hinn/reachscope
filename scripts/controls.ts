import { readFileSync } from 'node:fs';
import { analyzeFiles } from '../packages/core/dist/index.js';
import { observations, reset } from '../research/benchmarks/v1/libraries/ink/index.ts';
import { run as declared } from '../research/benchmarks/v1/libraries/ink/control/declared.ts';
import { run as imported } from '../research/benchmarks/v1/libraries/ink/control/imported.ts';
import { run as referenced } from '../research/benchmarks/v1/libraries/ink/control/referenced.ts';
import { run as dead } from '../research/benchmarks/v1/libraries/ink/control/dead.ts';
import { run as direct } from '../research/benchmarks/v1/libraries/ink/control/direct.ts';
import { run as callback } from '../research/benchmarks/v1/libraries/ink/control/callback.ts';
import { run as computed } from '../research/benchmarks/v1/libraries/ink/control/computed.ts';

/** Only the explicitly imported controls above may run. No input paths or dynamic imports. */
export function controls() {
  const base = new URL('../research/benchmarks/v1/libraries/ink/control/', import.meta.url);
  const manifest = readFileSync(new URL('app.package.json', base), 'utf8');
  return Object.entries({ declared, imported, referenced, dead, direct, callback, computed }).map(
    ([name, run]) => {
      const text = readFileSync(new URL(name + '.ts', base), 'utf8');
      const inventory = analyzeFiles({ 'package.json': manifest, 'index.ts': text });
      reset();
      run();
      const values = observations();
      return {
        name,
        states: [...new Set(inventory.entries.map((item) => item.state))],
        staticCalls: inventory.entries.filter(
          (e) => e.symbol === 'paint' && e.state === 'STATIC_CALL_OBSERVED',
        ).length,
        runtimeCalls: values.length,
        values,
      };
    },
  );
}
