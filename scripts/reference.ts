import { strictEqual } from 'node:assert';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const root = fileURLToPath(new URL('../', import.meta.url));
const reference = join(root, 'research/benchmarks/reference');
const manifest: { commit: string; files: Record<string, string> } = JSON.parse(
  readFileSync(join(reference, 'manifest.json'), 'utf8'),
);
const packages = [
  'shared',
  'typescript-analyzer',
  'vue-analyzer',
  'core',
  'benchmark',
  'advisory-importer',
  'database',
];

function link(target: string, name: string) {
  mkdirSync(dirname(name), { recursive: true });
  symlinkSync(realpathSync(target), name, 'junction');
}

/** Compile only pinned ReachScope sources. No scanned files, network or package installation. */
export function withReference<T>(run: (dir: string) => T): T {
  const stage = mkdtempSync(join(tmpdir(), 'reachscope-reference-'));
  try {
    console.log('Replaying reference', manifest.commit);
    for (const [name, digest] of Object.entries(manifest.files)) {
      if (
        !/^(?:packages\/[\w-]+\/(?:package\.json|src\/(?:[\w-]+\/)*[\w-]+\.ts)|scripts\/[\w-]+\.ts)$/.test(
          name,
        )
      )
        throw new Error('Invalid reference path: ' + name);
      const frozen = join(reference, name);
      const bytes = readFileSync(existsSync(frozen) ? frozen : join(root, name));
      strictEqual(
        createHash('sha256').update(bytes).digest('hex'),
        digest,
        'Historical source changed. Restore the original under research/benchmarks/reference/' +
          name,
      );
      const dest = join(stage, name);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, bytes);
      if (name.includes('/src/')) {
        const js = join(stage, name.replace('/src/', '/dist/').replace(/\.ts$/, '.js'));
        const { outputText } = ts.transpileModule(bytes.toString('utf8'), {
          fileName: name,
          compilerOptions: {
            target: ts.ScriptTarget.ES2022,
            module: ts.ModuleKind.ESNext,
            verbatimModuleSyntax: true,
          },
        });
        mkdirSync(dirname(js), { recursive: true });
        writeFileSync(js, outputText);
      }
    }
    writeFileSync(join(stage, 'package.json'), '{"type":"module","private":true}');
    copyFileSync(join(root, 'pnpm-lock.yaml'), join(stage, 'pnpm-lock.yaml'));
    link(join(root, 'node_modules'), join(stage, 'node_modules'));
    for (const name of packages) {
      const dir = join(stage, 'packages', name);
      const pkg: { dependencies: Record<string, string> } = JSON.parse(
        readFileSync(join(dir, 'package.json'), 'utf8'),
      );
      for (const dependency of Object.keys(pkg.dependencies)) {
        const path = dependency.startsWith('@reachscope/')
          ? join(stage, 'packages', dependency.slice('@reachscope/'.length))
          : join(root, 'packages', name, 'node_modules', dependency);
        link(path, join(dir, 'node_modules', dependency));
      }
    }
    for (const path of [
      'benchmarks/v1',
      'benchmarks/v2',
      'benchmarks/locations-v1.json',
      'results/v1',
      'results/v2/revised',
    ])
      cpSync(join(root, 'research', path), join(stage, 'research', path), { recursive: true });
    execFileSync(process.execPath, ['scripts/benchmark-assets.ts'], { cwd: stage });
    return run(stage);
  } finally {
    rmSync(stage, { recursive: true, force: true, maxRetries: 3 });
  }
}
