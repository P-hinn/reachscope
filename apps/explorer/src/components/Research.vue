<script setup lang="ts">
import { ref } from 'vue';
import { ArrowRight, BookOpen } from '@lucide/vue';
import { notes } from '../data';
defineEmits<{ go: [hash: string] }>();
const selected = ref(0);
const topics = [
  [
    'Project scope',
    'ReachScope records library bindings in TypeScript and Vue. It separates package declarations, imports, references and visible calls. None of these states confirms execution or rules out risk.',
  ],
  [
    'Research questions',
    'How often does semantic binding improve attribution? Which calls exist only in a Vue template? When does the analyzer abstain, and when does it miss ambiguity?',
  ],
  [
    'Methodology',
    'Each case asks about one package and export. Text search, per-file AST matching and a TypeChecker inventory receive the same input without labels. Unknown targets are evaluated separately. A missed positive counts against recall.',
  ],
  [
    'Results',
    'The original and follow-up runs are kept separately. Inspect individual disagreements and unknown cases in Benchmarks. Seven controlled programs show how direct call sites differ from runtime observations.',
  ],
  [
    'Limitations',
    'The samples are constructed and share patterns. Results after development are regression evidence. Neither set estimates performance in unobserved applications. No target code runs during analysis.',
  ],
  [
    'Experiment log',
    'The main set and stress set were frozen separately. Local object propagation was revised after the first trials. Timing and heap observations come from isolated processes, outside deterministic output.',
  ],
  [
    'Related work',
    'The review covers OSV, the GitHub Advisory Database, JsVul, TAPIR, Jelly, OSV-Scanner, govulncheck, CodeQL, Dependency-Track, OpenVEX and CycloneDX. No claim of global novelty or direct performance comparison is made.',
  ],
] as const;
</script>
<template>
  <div class="research-grid">
    <nav class="panel topic-list" aria-label="Research topics">
      <button
        v-for="(topic, i) in topics"
        :key="topic[0]"
        :class="{ active: selected === i }"
        @click="selected = i"
      >
        {{ topic[0] }}
      </button>
    </nav>
    <article class="panel reading">
      <BookOpen :size="22" class="blue" />
      <h2>{{ topics[selected]?.[0] }}</h2>
      <p>{{ topics[selected]?.[1] }}</p>
      <button class="link" @click="$emit('go', 'benchmarks')">
        Inspect the experiments <ArrowRight :size="15" />
      </button>
      <h3>Reproduce locally</h3>
      <pre class="code-box">
pnpm install --frozen-lockfile
pnpm research:verify
pnpm research:run</pre>
      <p class="muted">
        Verification compares archived predictions and controlled events. A fresh run writes
        profiles to the local artifacts directory.
      </p>
      <details :key="selected">
        <summary>Original research notes · German</summary>
        <pre class="notes" lang="de">{{ notes[selected] }}</pre>
      </details>
    </article>
  </div>
</template>
