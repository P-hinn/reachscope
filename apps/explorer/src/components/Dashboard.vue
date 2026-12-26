<script setup lang="ts">
import { computed, ref } from 'vue';
import { ArrowRight, Boxes, Braces, FileCode2, ShieldAlert, Info } from '@lucide/vue';
import type { Advisory, Entry, EvidenceState } from '@reachscope/shared';
import { type Workspace, states, names } from '../data';
import Advisories from './Advisories.vue';
import Empty from './Empty.vue';

const props = defineProps<{ workspace: Workspace }>();
defineEmits<{ select: [item: Advisory]; go: [page: string] }>();
const entries = computed(() => props.workspace.inventory.entries);
const packages = computed(() => names(entries.value));
const matched = computed(() =>
  props.workspace.type === 'Database'
    ? props.workspace.records
    : props.workspace.assessments.map((a) => a.advisory),
);
const counts = computed(() => [
  {
    icon: Boxes,
    label: 'Packages',
    count: packages.value.length,
    caption: 'In project inventory',
    page: 'packages',
    color: 'var(--blue)',
  },
  {
    icon: FileCode2,
    label: 'Observations',
    count: entries.value.length,
    caption: props.workspace.inventory.files.length + ' source files',
    page: 'inventory',
    color: 'var(--purple)',
  },
  {
    icon: Braces,
    label: 'Static calls',
    count: entries.value.filter((e) => e.state === 'STATIC_CALL_OBSERVED').length,
    caption: 'Explicit call sites',
    page: 'inventory/calls',
    color: 'var(--mint)',
  },
  {
    icon: ShieldAlert,
    label: 'Advisories',
    count: new Set(matched.value.map((a) => a.advisoryId)).size,
    caption: props.workspace.type === 'Database' ? 'In this snapshot' : 'Matching packages',
    page: 'advisories',
    color: 'var(--amber)',
  },
]);
const mode = ref('all');
const keys = Object.keys(states) as EvidenceState[];
const groups = computed(() => {
  const map = new Map<string, Entry[]>();
  for (const e of entries.value) {
    if (mode.value === 'calls' && e.state !== 'STATIC_CALL_OBSERVED') continue;
    const items = map.get(e.packageName) ?? [];
    items.push(e);
    map.set(e.packageName, items);
  }
  return [...map.entries()]
    .map(([name, items]) => ({
      name,
      total: items.length,
      segments: keys
        .map((key) => ({ key, ...states[key], count: items.filter((i) => i.state === key).length }))
        .filter((s) => s.count),
    }))
    .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name))
    .slice(0, 6);
});
const maximum = computed(() => Math.max(1, ...groups.value.map((row) => row.total)));
const breakdown = computed(() => {
  let offset = 0;
  return keys
    .map((key) => {
      const count = entries.value.filter((e) => e.state === key).length;
      const length = (100 * count) / (entries.value.length || 1);
      const piece = { key, ...states[key], count, length, offset };
      offset += length;
      return piece;
    })
    .filter((p) => p.count);
});
</script>
<template>
  <div class="overview-grid">
    <button
      v-for="stat in counts"
      :key="stat.label"
      class="overview-stat"
      @click="$emit('go', stat.page)"
    >
      <span class="stat-label"
        ><component :is="stat.icon" :size="16" :style="{ color: stat.color }" />{{
          stat.label
        }}</span
      >
      <strong>{{ stat.count.toLocaleString('en-US') }}</strong>
      <small>{{ stat.caption }}</small>
    </button>
  </div>
  <div class="dashboard-charts">
    <section class="panel usage-chart">
      <div class="panel-head">
        <h2>Usage by package</h2>
        <select v-model="mode" class="select small-select" aria-label="Package activity">
          <option value="all">All states</option>
          <option value="calls">Static calls</option>
        </select>
      </div>
      <div v-if="groups.length" class="bar-list">
        <button
          v-for="row in groups"
          :key="row.name"
          class="chart-row"
          @click="$emit('go', 'package/' + encodeURIComponent(row.name))"
        >
          <span class="flex items-center justify-between gap-2"
            ><code class="truncate">{{ row.name }}</code
            ><b>{{ row.total }}<span class="sr-only"> observations</span></b></span
          >
          <span class="track"
            ><span
              v-for="seg in row.segments"
              :key="seg.key"
              class="segment"
              :title="seg.label + ' · ' + seg.count"
              :style="{ background: seg.color, width: (100 * seg.count) / maximum + '%' }"
            ></span
          ></span>
        </button>
      </div>
      <Empty
        v-else
        title="No activity to show"
        description="Select all states or open a local project report."
      />
      <div class="chart-foot">
        <span>{{ groups.length }} of {{ packages.length }} packages</span
        ><button class="link" @click="$emit('go', 'packages')">
          Packages <ArrowRight :size="14" />
        </button>
      </div>
    </section>
    <section class="panel donut-chart">
      <div class="panel-head">
        <h2>Observation types</h2>
        <button
          class="icon-button"
          aria-label="Browse API inventory"
          @click="$emit('go', 'inventory')"
        >
          <ArrowRight :size="17" />
        </button>
      </div>
      <div class="breakdown">
        <div class="donut">
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="51" fill="none" stroke="var(--track)" stroke-width="12" />
            <circle
              v-for="piece in breakdown"
              :key="piece.key"
              cx="60"
              cy="60"
              r="51"
              fill="none"
              :stroke="piece.color"
              stroke-width="12"
              pathLength="100"
              :stroke-dasharray="
                Math.max(0.05, piece.length - (breakdown.length === 1 ? 0 : 0.65)) + ' 100'
              "
              :stroke-dashoffset="-piece.offset"
              transform="rotate(-90 60 60)"
            />
          </svg>
          <div>
            <strong>{{ entries.length }}</strong><small>observations</small>
          </div>
        </div>
        <div class="legend">
          <button
            v-for="piece in breakdown"
            :key="piece.key"
            class="legend-row"
            @click="$emit('go', 'inventory/' + piece.key)"
          >
            <i :style="{ background: piece.color }"></i><span>{{ piece.label }}</span
            ><b>{{ piece.count }}</b>
          </button>
          <span v-if="!entries.length" class="muted">No inventory loaded</span>
        </div>
      </div>
    </section>
  </div>
  <Advisories
    :records="matched"
    compact
    :heading="workspace.type === 'Database' ? 'Snapshot advisories' : 'Project advisories'"
    @select="$emit('select', $event)"
    @browse="$emit('go', 'advisories')"
  />
  <div class="caption">
    <Info :size="15" class="shrink-0" /><span
      >Static calls do not confirm runtime execution. Missing observations cannot rule out
      risk.</span
    >
  </div>
</template>
