<script setup lang="ts">
import { ref, onMounted, computed } from 'vue';
import { X, ArrowRight } from '@lucide/vue';
import { UNKNOWN, canonicalJson, type Advisory, type Entry } from '@reachscope/shared';
import { conflicts, identity } from '@reachscope/database/snapshot';
import { states, labels, display, date, position, type Workspace } from '../data';
const props = defineProps<{ item: Advisory | Entry; workspace: Workspace }>();
defineEmits<{ dismiss: []; go: [hash: string] }>();
const modal = ref<HTMLDialogElement>();
onMounted(() => modal.value?.showModal());
const record = computed(() => ('advisoryId' in props.item ? props.item : undefined));
const assessment = computed(() => {
  const a = record.value;
  if (!a) return;
  return props.workspace.assessments.find(
    (row) =>
      identity(row.advisory) === identity(a) && canonicalJson(row.advisory) === canonicalJson(a),
  );
});
const conflict = computed(
  () => record.value && conflicts(props.workspace.records).has(identity(record.value)),
);
</script>
<template>
  <dialog
    ref="modal"
    class="inspector"
    aria-labelledby="inspector-title"
    @close="$emit('dismiss')"
    @click.self="modal?.close()"
  >
    <div class="inspect-body">
      <div class="inspect-top">
        <span>{{ record ? 'Advisory record' : 'API observation' }}</span><button
          aria-label="Close details"
          class="icon-button"
          autofocus
          @click="modal?.close()"
        >
          <X :size="19" />
        </button>
      </div>
      <button
        class="link mb-3"
        @click="$emit('go', 'package/' + encodeURIComponent(item.packageName))"
      >
        <code>{{ item.packageName }}</code> <ArrowRight :size="14" />
      </button>
      <template v-if="'advisoryId' in item">
        <h2 id="inspector-title">{{ item.summary }}</h2>
        <code class="small">{{ item.advisoryId }}</code>
        <p v-if="conflict" class="notice">
          Conflicting information. Review all available revisions.
        </p>
        <dl class="properties">
          <dt>Published</dt>
          <dd>{{ date(item.published) }}</dd>
          <dt>Modified</dt>
          <dd>{{ date(item.modified) }}</dd>
          <dt>Withdrawn</dt>
          <dd>{{ date(item.withdrawn) }}</dd>
          <dt>Aliases</dt>
          <dd>
            <code>{{ item.aliases === UNKNOWN ? UNKNOWN : item.aliases.join(', ') }}</code>
          </dd>
          <dt>Fixed versions</dt>
          <dd>
            <code>{{
              item.fixedVersions === UNKNOWN ? UNKNOWN : item.fixedVersions.join(', ')
            }}</code>
          </dd>
          <dt>Verification</dt>
          <dd>{{ display(item.verification) }}</dd>
          <dt>Function data</dt>
          <dd>{{ display(item.quality) }}</dd>
          <dt>Data license</dt>
          <dd>{{ item.license }}</dd>
        </dl>
        <h3>Affected blocks</h3>
        <div v-for="(block, index) in item.affected" :key="index" class="code-box">
          <p>Block {{ index + 1 }}</p>
          <div v-if="block.ranges !== UNKNOWN">
            <div v-for="(range, n) in block.ranges" :key="n">
              <code>{{ range.type }}</code>
              <div v-for="(event, i) in range.events" :key="i">
                <code>{{ Object.keys(event)[0] }} · {{ Object.values(event)[0] }}</code>
              </div>
            </div>
          </div>
          <p v-else>Ranges · UNKNOWN</p>
          <p>Versions · {{ block.versions === UNKNOWN ? UNKNOWN : block.versions.join(', ') }}</p>
          <p>
            Functions · {{ block.functions === UNKNOWN ? UNKNOWN : block.functions.join(', ') }}
          </p>
        </div>
        <template v-if="assessment">
          <h3>Project evidence</h3>
          <p v-for="d in assessment.declarations" :key="d.file + d.range">
            <code>{{ d.file }} · {{ d.range }}</code> · {{ display(d.comparison) }}
          </p>
          <p v-if="assessment.functionEvidence === UNKNOWN">
            No explicit function names are available to compare.
          </p>
          <template v-else
            ><p v-for="row in assessment.functionEvidence" :key="row.block + row.symbol">
              <code>{{ row.symbol }}</code> · {{ display(row.state)
              }}<span v-for="site in row.locations" :key="JSON.stringify(site)" class="block"
                >{{ site.file }}:{{ site.line }}:{{ site.column }}</span
              >
            </p></template
          >
        </template>
        <details>
          <summary>Sources and license</summary>
          <p>{{ item.attribution }}</p>
          <p v-if="item.sources === UNKNOWN">Unknown</p>
          <template v-else
            ><p v-for="(s, i) in item.sources" :key="i">
              <b>{{ s.type }}</b> · {{ s.url }}
            </p></template
          >
        </details>
        <details>
          <summary>Field provenance · {{ Object.keys(item.provenance).length }} fields</summary>
          <div v-for="(origin, path) in item.provenance" :key="path" class="origin">
            <code>{{ path }}</code>
            <p>{{ origin.method }} · {{ origin.path }}</p>
            <p>{{ origin.source }}</p>
          </div>
        </details>
      </template>
      <template v-else>
        <h2 id="inspector-title">{{ item.symbol }}</h2>
        <code class="small">{{ position(item) }}</code>
        <dl class="properties">
          <dt>Observation</dt>
          <dd>{{ states[item.state].label }}</dd>
          <dt>Kind</dt>
          <dd>{{ display(item.kind) }}</dd>
          <dt>Method</dt>
          <dd>{{ labels[item.method] }}</dd>
          <dt>Confidence</dt>
          <dd>{{ display(item.confidence) }}</dd>
          <dt>Specifier</dt>
          <dd>
            <code>{{ item.specifier ?? UNKNOWN }}</code>
          </dd>
          <template v-if="item.declaredRange"
            ><dt>Declared range</dt>
            <dd>{{ item.declaredRange }}</dd></template
          >
        </dl>
        <h3>Reason</h3>
        <p>{{ item.reason }}</p>
        <h3>Known limitations</h3>
        <p v-for="limitation in item.limitations" :key="limitation">{{ limitation }}</p>
      </template>
    </div>
  </dialog>
</template>
