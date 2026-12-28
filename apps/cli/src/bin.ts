#!/usr/bin/env node
import { run } from './program.js';
import { clean } from '@reachscope/reporter';

// An asynchronous write can fail after the command already returned. Keep the
// process-wide listeners in the executable so callers of createCli own their I/O.
process.stderr.on('error', () => {
  process.exitCode = 1;
});
process.stdout.on('error', (error: Error) => {
  process.exitCode = 1;
  process.stderr.write('reachscope: stdout: ' + clean(error.message) + '\n');
});
await run();
