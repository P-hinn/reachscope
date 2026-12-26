<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { Search, ChevronRight, Info } from '@lucide/vue';
import { methods, type BenchmarkData, type Method } from '@reachscope/benchmark/contracts';
import { display, studies, profiles, percent, matches } from '../data';
import Empty from './Empty.vue';
const props = defineProps<{ custom: BenchmarkData | undefined }>();
const titles = [
  'Main · Follow-up',
  'Main · Initial',
  'Challenge · Follow-up',
  'Challenge · Initial',
];
const methodNames: Record<Method, string> = {
  text: 'Text search',
  ast: 'Syntax tree',
  semantic: 'TypeChecker',
};
const colors: Record<Method, string> = {
  text: 'var(--slate)',
  ast: 'var(--purple)',
  semantic: 'var(--blue)',
};
const all = computed(() => (props.custom ? [...studies, props.custom] : studies));
const selected = ref(props.custom ? studies.length : 0);
watch(
  () => props.custom,
  () => (selected.value = props.custom ? studies.length : 0),
);
const data = computed(() => all.value[selected.value] ?? studies[0]);
const search = ref('');
const filter = ref('all');
const limit = ref(30);
const expanded = ref('');
const rows = computed(
  () =>
    data.value?.cases.filter(
      (item) =>
        matches(search.value, item.id, item.description, ...item.constructs) &&
        (filter.value === 'all' ||
          (filter.value === 'errors' && item.outcomes.semantic.status !== 'MATCH') ||
          (filter.value === 'unknown' && item.expected === 'UNKNOWN')),
    ) ?? [],
);
watch([search, filter, selected], () => {
  limit.value = 30;
  expanded.value = '';
});
</script>
<template>
  <template v-if="data">
    <div class="flex flex-wrap gap-3 justify-between items-center mb-5">
      <select v-model="selected" class="select" aria-label="Benchmark suite">
        <option v-for="(_, index) in all" :key="index" :value="index">
          {{ titles[index] ?? 'Local import' }}
        </option>
      </select>
      <span class="muted text-sm"
        >{{ data.cases.length }} cases · {{ data.metrics.semantic.resolvable }} resolvable ·
        {{ data.metrics.semantic.unresolvable }} uncertain</span
      >
    </div>
    <section class="panel">
      <div class="panel-head">
        <h2>Method comparison</h2>
        <code class="small">{{ data.corpusVersion }}</code>
      </div>
      <div class="scroll">
        <table class="metrics-table">
          <thead>
            <tr>
              <th>Method</th>
              <th>Precision</th>
              <th>Recall</th>
              <th>F1 score</th>
              <th>FP</th>
              <th>FN</th>
              <th>Unknown</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="method in methods" :key="method">
              <td>
                <b>{{ methodNames[method] }}</b>
              </td>
              <td v-for="stat in ['precision', 'recall', 'f1'] as const" :key="stat">
                {{ percent(data.metrics[method][stat]) }}
                <span class="track"
                  ><span
                    class="segment"
                    :style="{
                      background: colors[method],
                      width: 100 * (data.metrics[method][stat] ?? 0) + '%',
                    }"
                /></span>
              </td>
              <td>{{ data.metrics[method].fp }}</td>
              <td>{{ data.metrics[method].fn }}</td>
              <td>
                {{ data.metrics[method].unknown }} ({{ percent(data.metrics[method].unknownRate) }})
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="panel-foot truncate">
        <code class="small truncate" :title="data.corpusSha256"
          >SHA-256 · {{ data.corpusSha256 }}</code
        >
      </div>
    </section>
    <div class="caption">
      <Info :size="15" class="shrink-0" /><span
        >Follow-up runs use cases that informed development. Unknown targets are scored separately.
        The TypeChecker identified {{ data.metrics.semantic.recognizedUnknown }} of
        {{ data.metrics.semantic.unresolvable }} uncertain targets.</span
      >
    </div>
    <section v-if="selected === 0" class="panel mt-5">
      <div class="panel-head"><h2>Resource observations</h2></div>
      <div class="scroll">
        <table>
          <thead>
            <tr>
              <th>Method</th>
              <th>Time</th>
              <th>Sampled heap peak</th>
              <th>Sampled RSS peak</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in profiles.medians" :key="row.method">
              <td>{{ methodNames[row.method as Method] }}</td>
              <td>{{ row.elapsedMs.toFixed(2) }} ms</td>
              <td>{{ (row.sampledPeakHeapBytes / 1048576).toFixed(2) }} MiB</td>
              <td>{{ (row.sampledPeakRssBytes / 1048576).toFixed(2) }} MiB</td>
            </tr>
          </tbody>
        </table>
      </div>
      <div class="panel-foot">
        Median of {{ profiles.repetitions }} processes · {{ profiles.environment.cpu }} · Node
        {{ profiles.environment.node }}
      </div>
    </section>
    <h2 class="section-title">Case results</h2>
    <section class="panel">
      <div class="table-tools">
        <label class="field grow"
          ><Search :size="16" /><input
            v-model="search"
            type="search"
            placeholder="Search IDs or language constructs"
            aria-label="Search cases"
        /></label>
        <select v-model="filter" class="select" aria-label="Case filter">
          <option value="all">All cases</option>
          <option value="errors">TypeChecker disagreements</option>
          <option value="unknown">Uncertain targets</option>
        </select>
      </div>
      <div v-if="rows.length" class="scroll">
        <table>
          <thead>
            <tr>
              <th>Case</th>
              <th>Expected</th>
              <th v-for="m in methods" :key="m">{{ methodNames[m] }}</th>
            </tr>
          </thead>
          <tbody>
            <template v-for="item in rows.slice(0, limit)" :key="item.id">
              <tr class="clickable" @click="expanded = expanded === item.id ? '' : item.id">
                <td>
                  <button
                    class="cell-action"
                    :aria-expanded="expanded === item.id"
                    @click.stop="expanded = expanded === item.id ? '' : item.id"
                  >
                    <ChevronRight
                      class="shrink-0"
                      :class="{ 'rotate-90': expanded === item.id }"
                      :size="15"
                    /><span
                      ><code class="small">{{ item.id }}</code
                      ><span class="block whitespace-normal min-w-48">{{
                        item.description
                      }}</span></span
                    >
                  </button>
                </td>
                <td>{{ display(item.expected) }}</td>
                <td v-for="m in methods" :key="m">
                  <span :class="item.outcomes[m].status !== 'MATCH' ? 'amber' : ''"
                    >{{ display(item.outcomes[m].actual)
                    }}{{ item.outcomes[m].status === 'MATCH' ? '' : ' *' }}</span
                  >
                </td>
              </tr>
              <tr v-if="expanded === item.id">
                <td class="case-detail" colspan="5">
                  <code>{{ item.target.packageName }} / {{ item.target.symbol }}</code> ·
                  {{ item.difficulty }}
                  <p>{{ item.constructs.join(' · ') }}</p>
                  <p v-for="m in methods" :key="m">
                    <b>{{ methodNames[m] }}</b> · {{ display(item.outcomes[m].status) }} ·
                    {{ item.outcomes[m].reason }}
                  </p>
                  <p>{{ item.limitations.join(' ') }}</p>
                </td>
              </tr>
            </template>
          </tbody>
        </table>
      </div>
      <Empty v-else title="No cases match" description="Change your search or case filter." />
      <div class="panel-foot">
        * Disagreement or abstention · {{ Math.min(rows.length, limit) }} of {{ rows.length
        }}<button v-if="limit < rows.length" class="link" @click="limit += 30">Show more</button>
      </div>
    </section>
  </template>
</template>
