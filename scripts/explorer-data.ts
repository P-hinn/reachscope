import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { analyzeProject, assess } from '../packages/core/dist/index.js';
import { z, advisorySchema } from '../packages/shared/dist/index.js';
import { benchmarkSchema } from '../packages/benchmark/dist/index.js';

const root = new URL('../', import.meta.url);
const dir = new URL('apps/explorer/.generated/', root);
mkdirSync(dir, { recursive: true });
const load = (path: string): unknown => JSON.parse(readFileSync(new URL(path, root), 'utf8'));
const records = z.array(advisorySchema).parse(load('data/advisories/v1.json'));
const examples = [
  ['Vue example', 'vue-project'],
  ['TypeScript example', 'typescript-project'],
  ['Monorepo example', 'monorepo-project'],
] as const;
import { fileURLToPath } from 'node:url';
const projects = examples.map(([name, folder]) => ({
  name,
  report: assess(
    analyzeProject(fileURLToPath(new URL('examples/' + folder, root))),
    records,
    'BUNDLED_SAMPLE',
  ),
}));
const benchmarks = ['predictions', 'baseline', 'challenge', 'challenge-initial'].map((name) =>
  benchmarkSchema.parse(load('research/results/v1/' + name + '.json')),
);
const notes = [
  'PROJECT_DESCRIPTION',
  'RESEARCH_QUESTIONS',
  'METHODOLOGY',
  'RESULTS',
  'LIMITATIONS',
  'EXPERIMENT_LOG',
  'STATE_OF_THE_ART',
].map((name) => readFileSync(new URL('research/' + name + '.md', root), 'utf8'));
const data = {
  projects,
  records,
  benchmarks,
  notes,
  profiles: load('research/results/v1/profiles.json'),
};
const target = new URL('data.json', dir);
const json = JSON.stringify(data);
writeFileSync(target, json);
