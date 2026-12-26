<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { ArrowRight, ChevronRight, Search, ShieldAlert } from '@lucide/vue';
import type { Advisory } from '@reachscope/shared';
import { hasFunctions, recordNames, date, matches } from '../data';
import Empty from './Empty.vue';
const props = defineProps<{ records: Advisory[]; compact?: boolean; heading?: string }>();
defineEmits<{ select: [record: Advisory]; browse: [] }>();
const search = ref('');
const filter = ref('all');
const limit = ref(40);
watch([search, filter], () => (limit.value = 40));
const filtered = computed(() =>
  props.records
    .filter(
      (item) =>
        matches(search.value, ...recordNames(item)) &&
        (filter.value === 'all' || (filter.value === 'with') === hasFunctions(item)),
    )
    .sort((a, b) => b.modified.localeCompare(a.modified)),
);
</script>
<template>
  <section class="panel">
    <div v-if="compact" class="panel-head">
      <h2>{{ heading ?? 'Project advisories' }}</h2>
      <button class="link" @click="$emit('browse')">View all <ArrowRight :size="14" /></button>
    </div>
    <div v-else class="table-tools">
      <label class="field grow"
        ><Search :size="16" /><input
          v-model="search"
          type="search"
          placeholder="Search ID, package or summary"
          aria-label="Search advisories"
      /></label>
      <select v-model="filter" class="select" aria-label="Function metadata">
        <option value="all">All metadata</option>
        <option value="with">With functions</option>
        <option value="missing">Missing functions</option>
      </select>
    </div>
    <div v-if="filtered.length" class="scroll">
      <table>
        <thead>
          <tr>
            <th>Advisory</th>
            <th>Package</th>
            <th>Function data</th>
            <th>Modified</th>
            <th aria-label="Inspect"></th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(record, index) in filtered.slice(0, compact ? 5 : limit)"
            :key="record.advisoryId + record.packageName + index"
            class="clickable"
            @click="$emit('select', record)"
          >
            <td>
              <button class="cell-action" @click.stop="$emit('select', record)">
                <ShieldAlert :size="17" class="shrink-0 subdued" /><span
                  ><b class="truncate block">{{
                    record.summary === 'UNKNOWN' ? record.advisoryId : record.summary
                  }}</b
                  ><code class="small">{{ record.advisoryId }}</code></span
                >
              </button>
            </td>
            <td>
              <code>{{ record.packageName }}</code>
            </td>
            <td>
              <span class="badge" :class="hasFunctions(record) ? 'mint' : 'amber'"
                ><i />{{
                  hasFunctions(record)
                    ? record.quality === 'PARTIAL'
                      ? 'Partial'
                      : 'Available'
                    : 'Unknown'
                }}</span
              >
            </td>
            <td class="muted">{{ date(record.modified) }}</td>
            <td><ChevronRight :size="16" class="subdued" /></td>
          </tr>
        </tbody>
      </table>
    </div>
    <Empty
      v-else
      :title="records.length ? 'No matching records' : 'No advisory records in this view'"
      :description="
        records.length
          ? 'Try a different search or filter.'
          : 'Review data coverage or open a local advisory report.'
      "
    />
    <div v-if="!compact && filtered.length" class="panel-foot">
      {{ Math.min(limit, filtered.length) }} of {{ filtered.length }} records<button
        v-if="limit < filtered.length"
        class="link"
        @click="limit += 40"
      >
        Show more
      </button>
    </div>
  </section>
</template>
