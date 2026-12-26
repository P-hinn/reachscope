<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef } from 'vue';
import {
  LayoutDashboard,
  ShieldAlert,
  Package,
  Braces,
  Database,
  BadgeCheck,
  BookOpen,
  FlaskConical,
  Search,
  Sun,
  Moon,
  ChevronsUpDown,
  FileUp,
  Menu,
  X,
  Folder,
  ArrowRight,
  PanelLeft,
  HardDrive,
  Check,
  Info,
} from '@lucide/vue';
import type { Advisory, Entry } from '@reachscope/shared';
import type { BenchmarkData } from '@reachscope/benchmark/contracts';
import { examples, decodeFile, recordNames, matches, names, states, type Workspace } from './data';
import Mark from './components/Mark.vue';
import Dashboard from './components/Dashboard.vue';
import Advisories from './components/Advisories.vue';
import EvidenceTable from './components/EvidenceTable.vue';
import Inspector from './components/Inspector.vue';
import DatabaseView from './components/DatabaseView.vue';
import Benchmarks from './components/Benchmarks.vue';
import Research from './components/Research.vue';

const navigation = [
  {
    title: 'Workspace',
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { id: 'advisories', label: 'Advisories', icon: ShieldAlert },
      { id: 'packages', label: 'Packages', icon: Package },
      { id: 'inventory', label: 'API inventory', icon: Braces },
    ],
  },
  {
    title: 'Database',
    items: [
      { id: 'coverage', label: 'Coverage', icon: Database },
      { id: 'quality', label: 'Data quality', icon: BadgeCheck },
    ],
  },
  {
    title: 'Research',
    items: [
      { id: 'benchmarks', label: 'Benchmarks', icon: FlaskConical },
      { id: 'research', label: 'Research notes', icon: BookOpen },
    ],
  },
];
const pages = navigation.flatMap((g) => g.items);
const hash = ref(window.location.hash.slice(1) || 'dashboard');
const mobile = ref(false),
  collapsed = ref(false),
  dark = ref(true);
const projectIndex = ref(0);
const custom = shallowRef<Workspace>();
const customBenchmark = shallowRef<BenchmarkData>();
const selected = shallowRef<Advisory | Entry>();
const openButton = ref<HTMLInputElement>();
const searchDialog = ref<HTMLDialogElement>();
const searchField = ref<HTMLInputElement>();
const search = ref('');
const notice = ref('');
const failed = ref(false);
const loading = ref(false);
const workspaces = computed(() => (custom.value ? [...examples, custom.value] : examples));
const workspace = computed(() => {
  const value = workspaces.value[projectIndex.value] ?? examples[0];
  if (!value) throw new Error('Example data missing');
  return value;
});
const view = computed(() => {
  const name = hash.value.split('/')[0] ?? '';
  return name === 'package' || pages.some((p) => p.id === name) ? name : 'dashboard';
});
const detail = computed(() => {
  try {
    return decodeURIComponent(hash.value.split('/').slice(1).join('/'));
  } catch {
    return '';
  }
});
const inventoryFilter = computed(() =>
  detail.value === 'calls'
    ? 'STATIC_CALL_OBSERVED'
    : Object.hasOwn(states, detail.value)
      ? detail.value
      : 'all',
);
const active = computed(() => (view.value === 'package' ? 'packages' : view.value));
const section = computed(
  () => navigation.find((g) => g.items.some((p) => p.id === active.value))?.title,
);
const title = computed(() =>
  view.value === 'package'
    ? detail.value
    : (pages.find((p) => p.id === view.value)?.label ?? 'Dashboard'),
);
const subtitle = computed(() => {
  const w = workspace.value;
  const info: Record<string, string> = {
    dashboard:
      w.type === 'Database'
        ? 'Advisory data from a local database export.'
        : 'Static API usage and advisory context for ' + w.name + '.',
    advisories:
      w.records.length +
      ' advisory records · ' +
      new Set(w.records.map((r) => r.advisoryId)).size +
      ' unique IDs. Each record describes one package.',
    packages: 'Explore packages in the current inventory and advisory data.',
    package: 'Source evidence and advisory records for this package.',
    inventory:
      w.inventory.entries.length +
      ' observations in ' +
      w.inventory.files.length +
      ' source files. Select an observation to inspect its evidence.',
    coverage: 'Availability of explicit function metadata by npm package.',
    quality: 'Completeness, verification and field provenance in this snapshot.',
    benchmarks: 'Compare three static approaches on controlled synthetic inputs.',
    research: 'Study design, reproducibility and open questions.',
  };
  return info[view.value];
});
const dbInfo = computed(() =>
  workspace.value.type === 'Example'
    ? 'Bundled sample'
    : workspace.value.type === 'Report'
      ? 'Report matches'
      : workspace.value.type === 'Database'
        ? 'Local database'
        : 'Inventory only',
);
function syncHash() {
  hash.value = window.location.hash.slice(1) || 'dashboard';
  selected.value = undefined;
  mobile.value = false;
  window.scrollTo(0, 0);
  document.title = title.value + ' · ReachScope';
}
function go(path: string) {
  searchDialog.value?.close();
  selected.value = undefined;
  mobile.value = false;
  if (window.location.hash === '#' + path) syncHash();
  else window.location.hash = path;
}
function inspect(value: Advisory | Entry) {
  searchDialog.value?.close();
  selected.value = value;
}
function switchWorkspace() {
  notice.value = '';
  go('dashboard');
}
function applyTheme() {
  document.documentElement.dataset.theme = dark.value ? 'dark' : 'light';
  try {
    localStorage.setItem('reachscope-theme', dark.value ? 'dark' : 'light');
  } catch {
    /* Local storage may be disabled for file URLs. */
  }
}
function toggleTheme() {
  dark.value = !dark.value;
  applyTheme();
}
async function loadFile(event: Event) {
  const input = event.currentTarget as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  input.value = '';
  loading.value = true;
  notice.value = '';
  try {
    if (file.size > 64 * 1024 * 1024) throw new Error('Too large');
    const data = decodeFile(file.name, await file.text());
    if ('corpusSha256' in data) {
      customBenchmark.value = data;
      go('benchmarks');
    } else {
      custom.value = data;
      projectIndex.value = examples.length;
      go(
        data.type === 'Database'
          ? 'advisories'
          : data.type === 'Inventory'
            ? 'inventory'
            : 'dashboard',
      );
    }
    failed.value = false;
    notice.value = 'Opened ' + file.name + ' locally. Reload this page to clear imported data.';
  } catch {
    failed.value = true;
    notice.value =
      'Could not open ' +
      file.name +
      '. Choose a ReachScope v1 inventory, report, benchmark or database export up to 64 MiB.';
  } finally {
    loading.value = false;
  }
}
const searchItems = computed(() => {
  const w = workspace.value;
  const rows: { name: string; hint: string; run: () => void }[] = [];
  for (const page of pages)
    if (matches(search.value, page.label))
      rows.push({ name: page.label, hint: 'View', run: () => go(page.id) });
  if (search.value.trim()) {
    const packages = new Set([
      ...names(w.inventory.entries),
      ...w.records.map((r) => r.packageName),
    ]);
    for (const name of packages)
      if (matches(search.value, name)) {
        rows.push({ name, hint: 'Package', run: () => go('package/' + encodeURIComponent(name)) });
        if (rows.length >= 12) break;
      }
    for (const record of w.records)
      if (matches(search.value, ...recordNames(record))) {
        rows.push({
          name: record.advisoryId + ' · ' + record.packageName,
          hint: 'Advisory',
          run: () => inspect(record),
        });
        if (rows.length >= 16) break;
      }
    for (const entry of w.inventory.entries)
      if (matches(search.value, entry.symbol, entry.file)) {
        rows.push({
          name: entry.packageName + ' / ' + entry.symbol,
          hint: entry.file + ':' + entry.line,
          run: () => inspect(entry),
        });
        if (rows.length >= 22) break;
      }
  }
  return rows;
});
async function openSearch() {
  search.value = '';
  searchDialog.value?.showModal();
  await nextTick();
  searchField.value?.focus();
}
function key(event: KeyboardEvent) {
  if (event.key === 'Escape') mobile.value = false;
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !selected.value) {
    event.preventDefault();
    void openSearch();
  }
}
onMounted(() => {
  try {
    dark.value = localStorage.getItem('reachscope-theme') !== 'light';
  } catch {
    dark.value = true;
  }
  applyTheme();
  syncHash();
  window.addEventListener('hashchange', syncHash);
  window.addEventListener('keydown', key);
});
onUnmounted(() => {
  window.removeEventListener('hashchange', syncHash);
  window.removeEventListener('keydown', key);
});
</script>

<template>
  <div class="shell" :class="{ collapsed, 'mobile-open': mobile }">
    <a class="skip" href="#content" @click.prevent="($refs.main as HTMLElement)?.focus()"
      >Skip to content</a
    >
    <button v-if="mobile" class="scrim" aria-label="Close menu" @click="mobile = false" />
    <aside class="sidebar" aria-label="Sidebar">
      <div class="brand">
        <Mark />ReachScope<button
          class="icon-button mobile-only ml-auto"
          aria-label="Close navigation"
          @click="mobile = false"
        >
          <X :size="18" />
        </button>
      </div>
      <div class="project-picker">
        <span class="folder-icon"><Folder :size="17" /></span>
        <div class="min-w-0 grow">
          <b class="truncate block">{{ workspace.name }}</b><small>{{
            workspace.type === 'Example' ? 'Sample project' : workspace.type
          }}</small>
        </div>
        <ChevronsUpDown :size="15" class="shrink-0 subdued" />
        <select v-model="projectIndex" aria-label="Project" @change="switchWorkspace">
          <option v-for="(w, i) in workspaces" :key="i" :value="i">{{ w.name }}</option>
        </select>
      </div>
      <nav class="navigation" aria-label="Main navigation">
        <div v-for="group in navigation" :key="group.title" class="nav-group">
          <p>{{ group.title }}</p>
          <a
            v-for="page in group.items"
            :key="page.id"
            :href="'#' + page.id"
            :aria-current="active === page.id ? 'page' : undefined"
            @click.prevent="go(page.id)"
          >
            <component :is="page.icon" :size="17" />{{ page.label }}
            <span v-if="page.id === 'advisories'" class="nav-count">{{
              workspace.records.length
            }}</span>
          </a>
        </div>
      </nav>
      <div class="sidebar-bottom">
        <button class="db-status" @click="go('coverage')">
          <Database :size="17" class="shrink-0" /><span
            ><b>{{ dbInfo }}</b
            ><small>{{ workspace.records.length }} advisory records</small></span
          ><ArrowRight :size="14" class="ml-auto" />
        </button>
        <div class="side-foot">
          <span><i /> Local only</span><code>v0.1.0</code>
        </div>
      </div>
    </aside>
    <div class="main-area">
      <header class="topbar">
        <div class="flex items-center gap-3 min-w-0">
          <button
            class="icon-button desktop-only"
            aria-label="Toggle sidebar"
            @click="collapsed = !collapsed"
          >
            <PanelLeft :size="17" />
          </button>
          <button
            class="icon-button mobile-only"
            aria-label="Open navigation"
            @click="mobile = true"
          >
            <Menu :size="20" />
          </button>
          <span class="divider desktop-only"></span>
          <span class="muted desktop-only">{{ section }}</span><span class="subdued desktop-only"
            >/</span
          >
          <span class="truncate">{{ view === 'package' ? 'Package details' : title }}</span>
        </div>
        <div class="actions">
          <button class="search-trigger" aria-keyshortcuts="Control+k Meta+k" @click="openSearch">
            <Search :size="15" /><span>Search</span><kbd>⌘ K</kbd
            ><b class="sr-only">Search workspace</b>
          </button>
          <button
            class="icon-button"
            :aria-label="dark ? 'Switch to light mode' : 'Switch to dark mode'"
            @click="toggleTheme"
          >
            <Sun v-if="dark" :size="18" /><Moon v-else :size="18" />
          </button>
          <input
            ref="openButton"
            class="hidden"
            type="file"
            accept="application/json,.json"
            aria-label="Open ReachScope file"
            @change="loadFile"
          />
          <button
            class="primary"
            :disabled="loading"
            title="Open a local inventory, advisory, database or benchmark JSON file"
            @click="openButton?.click()"
          >
            <FileUp :size="15" />{{ loading ? 'Opening…' : 'Open JSON' }}
          </button>
        </div>
      </header>
      <main id="content" ref="main" :key="projectIndex + ':' + hash" tabindex="-1">
        <div v-if="notice" class="notice" role="status">
          <Info v-if="failed" :size="17" /><Check v-else :size="17" /><span>{{ notice }}</span
          ><button aria-label="Dismiss message" class="icon-button ml-auto" @click="notice = ''">
            <X :size="15" />
          </button>
        </div>
        <div class="page-head">
          <div class="min-w-0">
            <h1>{{ title }}</h1>
            <p>{{ subtitle }}</p>
          </div>
          <span v-if="view === 'dashboard'" class="local-tag"
            ><HardDrive :size="14" />
            {{ workspace.type === 'Example' ? 'Sample data' : 'Local file' }}</span
          >
        </div>
        <Dashboard v-if="view === 'dashboard'" :workspace="workspace" @select="inspect" @go="go" />
        <Advisories
          v-else-if="view === 'advisories'"
          :records="workspace.records"
          @select="inspect"
          @browse="go('advisories')"
        />
        <EvidenceTable
          v-else-if="view === 'inventory'"
          :inventory="workspace.inventory"
          :initial="inventoryFilter"
          @select="inspect"
        />
        <Benchmarks v-else-if="view === 'benchmarks'" :custom="customBenchmark" />
        <Research v-else-if="view === 'research'" @go="go" />
        <DatabaseView
          v-else
          :view="view"
          :workspace="workspace"
          :selected="detail"
          @inspect="inspect"
          @go="go"
        />
      </main>
    </div>
    <Inspector
      v-if="selected"
      :workspace="workspace"
      :item="selected"
      @dismiss="selected = undefined"
      @go="go"
    />
    <dialog
      ref="searchDialog"
      class="search-dialog"
      aria-label="Search workspace"
      @click.self="searchDialog?.close()"
    >
      <div>
        <label class="search-field"
          ><Search :size="18" /><input
            ref="searchField"
            v-model="search"
            aria-label="Find a view, package, advisory or API"
            placeholder="Find a view, package, advisory or API"
            @keydown.enter.prevent.stop="searchItems[0]?.run()"
          /><kbd>Esc</kbd></label
        >
        <div class="search-results">
          <button v-for="(row, i) in searchItems" :key="i" @click="row.run">
            <span class="truncate">{{ row.name }}</span><small class="truncate">{{
              row.hint
            }}</small>
          </button>
          <p v-if="!searchItems.length" class="p-5 muted">No matching items in this workspace.</p>
        </div>
      </div>
    </dialog>
  </div>
</template>
