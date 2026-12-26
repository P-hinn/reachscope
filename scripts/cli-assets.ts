import { copyFileSync } from 'node:fs';
for (const [source, destination] of [
  ['data/advisories/v1.json', 'sample.json'],
  ['data/README.md', 'DATA-LICENSE.md'],
] as const) {
  copyFileSync(
    new URL('../' + source, import.meta.url),
    new URL('../apps/cli/dist/' + destination, import.meta.url),
  );
}
