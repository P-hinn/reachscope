import { execFileSync } from 'node:child_process';
import { cpSync } from 'node:fs';
import { join } from 'node:path';
import { withReference } from './reference.ts';

const version = process.argv[2];
const scripts =
  version === 'v1'
    ? ['experiment']
    : version === 'v2'
      ? ['semantic-experiment', 'transfer']
      : version === 'profile'
        ? ['semantic-profile']
        : undefined;
if (!scripts) throw new Error('Expected v1, v2 or profile');
const verify = process.argv.includes('--verify');
withReference((cwd) => {
  for (const name of scripts)
    execFileSync(process.execPath, ['scripts/' + name + '.ts', ...(verify ? ['--verify'] : [])], {
      cwd,
      stdio: 'inherit',
    });
  if (!verify) cpSync(join(cwd, 'artifacts/research'), 'artifacts/research', { recursive: true });
});
