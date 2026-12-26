<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import type { Inventory, Entry } from '@reachscope/shared';
import { ChevronRight, Search, TriangleAlert } from '@lucide/vue';
import { states, labels, position, matches } from '../data';
import Empty from './Empty.vue';
const props = defineProps<{ inventory: Inventory; initial?: string }>();
defineEmits<{ select: [entry: Entry] }>();
const state = ref(props.initial ?? 'all');
const method = ref('all');
const search = ref('');
const limit = ref(50);
watch([state, method, search], () => (limit.value = 50));
const results = computed(() =>
  props.inventory.entries.filter(
    (e) =>
      (state.value === 'all' || e.state === state.value) &&
      (method.value === 'all' || e.method === method.value) &&
      matches(search.value, e.packageName, e.symbol, e.file, e.specifier ?? ''),
  ),
);
</script>
<template>
  <div v-if="inventory.diagnostics.length" class="notice">
    <TriangleAlert :size="17" />
    <details>
      <summary>{{ inventory.diagnostics.length }} source diagnostics</summary>
      <p v-for="(d, i) in inventory.diagnostics" :key="i">
        <code>{{ d.file }}:{{ d.line }}:{{ d.column }} · {{ d.code }}</code> {{ d.message }}
      </p>
    </details>
  </div>
  <section class="panel">
    <div class="table-tools">
      <label class="field grow"
        ><Search :size="16" /><input
          v-model="search"
          type="search"
          placeholder="Search packages, symbols or paths"
          aria-label="Search inventory"
      /></label>
      <select v-model="state" class="select" aria-label="Usage state">
        <option value="all">All states</option>
        <option v-for="(value, key) in states" :key="key" :value="key">{{ value.label }}</option>
      </select>
      <select v-model="method" class="select" aria-label="Analysis method">
        <option value="all">All methods</option>
        <option v-for="(value, key) in labels" :key="key" :value="key">{{ value }}</option>
      </select>
    </div>
    <div v-if="results.length" class="scroll">
      <table>
        <thead>
          <tr>
            <th>Package / symbol</th>
            <th>Observation</th>
            <th>Method</th>
            <th>Location</th>
            <th aria-label="Inspect"></th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(entry, index) in results.slice(0, limit)"
            :key="index"
            class="clickable"
            @click="$emit('select', entry)"
          >
            <td>
              <button class="cell-action" @click.stop="$emit('select', entry)">
                <code>{{ entry.packageName }}<span class="muted"> / </span>{{ entry.symbol }}</code>
              </button>
            </td>
            <td>
              <span class="state"
                ><i :style="{ background: states[entry.state].color }" />{{
                  states[entry.state].label
                }}</span
              >
            </td>
            <td>{{ labels[entry.method] }}</td>
            <td>
              <code class="small">{{ position(entry) }}</code>
            </td>
            <td><ChevronRight :size="16" class="subdued" /></td>
          </tr>
        </tbody>
      </table>
    </div>
    <Empty
      v-else
      :title="inventory.entries.length ? 'No matching observations' : 'No observations loaded'"
      :description="
        inventory.entries.length
          ? 'Clear the search or expand the filters.'
          : 'Open an inventory or advisory report from the CLI.'
      "
    />
    <div v-if="results.length" class="panel-foot">
      {{ Math.min(limit, results.length) }} of {{ results.length }} observations<button
        v-if="limit < results.length"
        class="link"
        @click="limit += 50"
      >
        Show more
      </button>
    </div>
  </section>
</template>
