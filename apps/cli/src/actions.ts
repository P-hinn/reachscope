import type * as benchmark from '@reachscope/benchmark';
import type * as core from '@reachscope/core';
import type * as semantic from '@reachscope/core/semantic';

export interface Engines {
  benchmark: typeof benchmark;
  core: typeof core;
  semantic: typeof semantic;
}

// The executable uses parseAsync, so it only pays for the chosen command.
// Embedders can keep using parse for the previously synchronous actions.
export function withEngine<T>(loaded: T | undefined, load: () => Promise<T>) {
  return <Args extends unknown[]>(run: (engine: T, ...args: Args) => void) =>
    (...args: Args) =>
      loaded ? run(loaded, ...args) : load().then((engine) => run(engine, ...args));
}
