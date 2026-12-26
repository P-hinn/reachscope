<script setup lang="ts">
import { computed } from 'vue';
import { chunk as pages, capitalize } from 'lodash';
import { ListPanel } from '@demo/widgets';

const props = defineProps<{ items: string[] }>();
const groups = computed(() => pages(props.items, 2));
</script>

<template>
  <list-panel v-for="group in groups" :key="group[0]">
    <button @click="capitalize(group[0])">{{ capitalize(group[0]) }}</button>
  </list-panel>
</template>
