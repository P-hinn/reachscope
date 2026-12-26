<script setup lang="ts">
import { CircleDashed } from '@lucide/vue';
defineProps<{ title: string; description: string }>();
</script>
<template>
  <div class="empty">
    <CircleDashed :size="25" /><strong>{{ title }}</strong>
    <p>{{ description }}</p>
  </div>
</template>
