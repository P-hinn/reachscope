<script lang="ts">
import { defineComponent } from 'vue';
import { capitalize } from 'lodash';

export default defineComponent({
  methods: { title: capitalize },
  computed: {
    heading() { return capitalize('preview'); },
  },
});
</script>

<template>
  <h2>{{ heading }}</h2>
  <span>{{ title('example') }}</span>
</template>
