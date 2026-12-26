import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import tailwind from '@tailwindcss/vite';

export default defineConfig({
  base: './',
  plugins: [vue(), tailwind()],
  build: {
    target: 'es2022',
    assetsInlineLimit: 10_000_000,
    modulePreload: false,
    cssCodeSplit: false,
    rolldownOptions: { output: { codeSplitting: false } },
    chunkSizeWarningLimit: 1300,
  },
});
