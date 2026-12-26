import { copyFileSync } from 'node:fs';
for (const name of ['cases.json', 'challenge.json'])
  copyFileSync(
    new URL('../research/benchmarks/v1/' + name, import.meta.url),
    new URL('../packages/benchmark/dist/' + name, import.meta.url),
  );
