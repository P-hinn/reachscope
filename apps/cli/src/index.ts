import * as benchmark from '@reachscope/benchmark';
import * as core from '@reachscope/core';
import * as semantic from '@reachscope/core/semantic';
import { buildProgram } from './program.js';
export { run } from './program.js';

/** Preserve synchronous analysis actions for embedded Commander consumers. */
export function createCli() {
  return buildProgram({ benchmark, core, semantic });
}
