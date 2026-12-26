<script setup lang="ts">
import { computed, ref } from 'vue';
import { ArrowLeft, ChevronRight, Package, Search } from '@lucide/vue';
import type { Advisory, Entry } from '@reachscope/shared';
import { UNKNOWN } from '@reachscope/shared';
import { conflicts, identity } from '@reachscope/database/snapshot';
import { hasFunctions, matches, names, percent, type Workspace } from '../data';
import Empty from './Empty.vue';
import EvidenceTable from './EvidenceTable.vue';
import Advisories from './Advisories.vue';

const props = defineProps<{ workspace: Workspace; view: string; selected: string }>();
defineEmits<{ go: [hash: string]; inspect: [value: Entry | Advisory] }>();
const query = ref('');
const entries = computed(() => props.workspace.inventory.entries);
const records = computed(() => props.workspace.records);
const conflictSet = computed(() => conflicts(records.value));
const quality = computed(() => {
  const rows = records.value;
  return [
    [
      'Function metadata',
      rows.filter(hasFunctions).length,
      'At least one explicit list in an affected block.',
    ],
    [
      'Fixed versions',
      rows.filter((a) => a.fixedVersions !== UNKNOWN).length,
      'At least one fixed version explicitly reported.',
    ],
    [
      'Source references',
      rows.filter((a) => a.sources !== UNKNOWN).length,
      'One or more upstream reference URLs.',
    ],
    [
      'Known data license',
      rows.filter((a) => a.license !== UNKNOWN).length,
      'A license value was supplied for the record.',
    ],
    [
      'Verified records',
      rows.filter((a) => a.verification === 'VERIFIED').length,
      'Marked as manually verified in the input.',
    ],
    [
      'Conflicting records',
      rows.filter((a) => conflictSet.value.has(identity(a))).length,
      'Inconsistent metadata or tied revisions.',
    ],
  ] as const;
});
const packages = computed(() => {
  const inUse = new Set(names(entries.value));
  const namesInView = new Set(records.value.map((r) => r.packageName));
  if (props.view === 'packages') for (const name of inUse) namesInView.add(name);
  const aggregate = new Map<
    string,
    { records: number; withFunctions: number; observations: number; calls: number }
  >();
  for (const name of namesInView)
    aggregate.set(name, { records: 0, withFunctions: 0, observations: 0, calls: 0 });
  for (const r of records.value) {
    const row = aggregate.get(r.packageName);
    if (row) {
      row.records++;
      if (hasFunctions(r)) row.withFunctions++;
    }
  }
  for (const entry of entries.value) {
    const row = aggregate.get(entry.packageName);
    if (row) {
      row.observations++;
      if (entry.state === 'STATIC_CALL_OBSERVED') row.calls++;
    }
  }
  return [...aggregate]
    .map(([name, value]) => ({ name, ...value }))
    .filter((row) => matches(query.value, row.name))
    .sort(
      (a, b) =>
        b.observations - a.observations || b.records - a.records || a.name.localeCompare(b.name),
    );
});
const limit = ref(50);
const packageRecords = computed(() =>
  records.value.filter((a) => a.packageName === props.selected),
);
const packageInventory = computed(() => ({
  ...props.workspace.inventory,
  diagnostics: [],
  entries: entries.value.filter((e) => e.packageName === props.selected),
}));
const ranges = computed(() => [
  ...new Set(
    packageInventory.value.entries
      .filter((e) => e.state === 'DEPENDENCY_DECLARED')
      .map((e) => e.declaredRange ?? UNKNOWN),
  ),
]);
const withFunctions = computed(() => records.value.filter(hasFunctions).length);
</script>
<template>
  <template v-if="view === 'package'">
    <button class="link mb-4" @click="$emit('go', 'packages')">
      <ArrowLeft :size="15" /> All packages
    </button>
    <div class="facts mb-5">
      <div>
        <small>Declared ranges</small><strong>{{ ranges.join(', ') || 'Unknown' }}</strong>
      </div>
      <div>
        <small>Observations</small><strong>{{ packageInventory.entries.length }}</strong>
      </div>
      <div>
        <small>Static calls</small
        ><strong>{{
          packageInventory.entries.filter((e) => e.state === 'STATIC_CALL_OBSERVED').length
        }}</strong>
      </div>
      <div>
        <small>Advisory records</small><strong>{{ packageRecords.length }}</strong>
      </div>
    </div>
    <h2 class="section-title">Advisory records</h2>
    <Advisories
      :records="packageRecords"
      @select="$emit('inspect', $event)"
      @browse="$emit('go', 'advisories')"
    />
    <h2 class="section-title">API usage</h2>
    <EvidenceTable :inventory="packageInventory" @select="$emit('inspect', $event)" />
  </template>
  <template v-else-if="view === 'quality'">
    <div v-if="records.length" class="quality-grid">
      <article
        v-for="[label, count, description] in quality"
        :key="label"
        class="panel quality-item"
      >
        <h2>{{ label }}</h2>
        <strong
          >{{ count }} <span>/ {{ records.length }}</span></strong
        >
        <div class="track">
          <span
            class="segment"
            :style="{
              width: percent(count / records.length),
              background: label === 'Conflicting records' ? 'var(--amber)' : 'var(--blue)',
            }"
          />
        </div>
        <p>{{ description }}</p>
      </article>
    </div>
    <h2 class="section-title">Record provenance</h2>
    <Advisories
      :records="records"
      @select="$emit('inspect', $event)"
      @browse="$emit('go', 'advisories')"
    />
  </template>
  <template v-else>
    <div v-if="view === 'coverage'" class="facts mb-5">
      <div>
        <small>Packages</small
        ><strong>{{ new Set(records.map((a) => a.packageName)).size }}</strong>
      </div>
      <div>
        <small>Advisory records</small><strong>{{ records.length }}</strong>
      </div>
      <div>
        <small>With functions</small><strong>{{ withFunctions }}</strong>
      </div>
      <div>
        <small>Function coverage</small
        ><strong>{{ percent(records.length ? withFunctions / records.length : null) }}</strong>
      </div>
    </div>
    <section class="panel">
      <div class="table-tools">
        <label class="field grow"
          ><Search :size="16" /><input
            v-model="query"
            type="search"
            placeholder="Find a package"
            aria-label="Find a package"
        /></label>
      </div>
      <div v-if="packages.length" class="scroll">
        <table>
          <thead>
            <tr>
              <th>Package</th>
              <th v-if="view === 'packages'">Observations</th>
              <th v-if="view === 'packages'">Static calls</th>
              <th>Records</th>
              <th>With functions</th>
              <th>Coverage</th>
              <th aria-label="Package details"></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in packages.slice(0, limit)"
              :key="row.name"
              class="clickable"
              @click="$emit('go', 'package/' + encodeURIComponent(row.name))"
            >
              <td>
                <button
                  class="cell-action"
                  @click.stop="$emit('go', 'package/' + encodeURIComponent(row.name))"
                >
                  <Package :size="16" class="subdued" /><code>{{ row.name }}</code>
                </button>
              </td>
              <td v-if="view === 'packages'">{{ row.observations }}</td>
              <td v-if="view === 'packages'">{{ row.calls }}</td>
              <td>{{ row.records }}</td>
              <td>{{ row.withFunctions }}</td>
              <td>{{ percent(row.records ? row.withFunctions / row.records : null) }}</td>
              <td><ChevronRight :size="16" class="subdued" /></td>
            </tr>
          </tbody>
        </table>
      </div>
      <Empty
        v-else
        title="No packages to display"
        description="Change your search or load a local database export."
      />
      <div v-if="packages.length" class="panel-foot">
        {{ Math.min(packages.length, limit) }} of {{ packages.length }} packages<button
          v-if="limit < packages.length"
          class="link"
          @click="limit += 50"
        >
          Show more
        </button>
      </div>
    </section>
    <p class="caption">
      Coverage is the share of advisory records with at least one reported function. A dash means no
      records are available.
    </p>
  </template>
</template>
