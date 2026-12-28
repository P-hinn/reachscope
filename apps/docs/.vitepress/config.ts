import { defineConfig } from 'vitepress';
import { searchSemantics } from './search.js';

export default defineConfig({
  title: 'ReachScope',
  description: 'Local semantic analysis and API change impact for TypeScript and JavaScript.',
  lang: 'en-US',
  outDir: './dist',
  cleanUrls: false,
  srcExclude: ['README.md'],
  head: [
    ['link', { rel: 'icon', href: '/reachscope.svg' }],
    ['link', { rel: 'stylesheet', href: '/contrast.css' }],
  ],
  markdown: { theme: { light: 'github-light-high-contrast', dark: 'github-dark-high-contrast' } },
  vue: { template: { compilerOptions: { nodeTransforms: [searchSemantics] } } },
  themeConfig: {
    logo: '/reachscope.svg',
    search: {
      provider: 'local',
      options: {
        translations: {
          // Separate the visible text from the adjacent K key in the button.
          button: { buttonText: 'Search ', buttonAriaLabel: 'Search, K with Ctrl or Command' },
          modal: {
            footer: { navigateText: 'Arrow keys to navigate', selectText: 'Enter to select' },
          },
        },
      },
    },
    notFound: {
      quote: 'Search the documentation or return to the start page.',
      linkText: 'Go to ReachScope',
      linkLabel: 'Go to ReachScope',
    },
    nav: [
      { text: 'Guide', link: '/guide/start' },
      { text: 'Reference', link: '/reference/cli' },
      { text: 'Research', link: '/research' },
    ],
    sidebar: [
      {
        text: 'Getting started',
        items: [
          { text: 'Run the first scan', link: '/guide/start' },
          { text: 'Read the evidence', link: '/guide/evidence' },
          { text: 'Open the explorer', link: '/guide/explorer' },
        ],
      },
      {
        text: 'Reference',
        items: [
          { text: 'Usage and change impact', link: '/reference/semantic' },
          { text: 'CLI and settings', link: '/reference/cli' },
          { text: 'Advisory data', link: '/reference/data' },
          { text: 'Analysis limits', link: '/reference/analysis' },
          { text: 'Package interfaces', link: '/reference/packages' },
        ],
      },
      {
        text: 'Evaluation',
        items: [
          { text: 'Experiments and results', link: '/research' },
          { text: 'Contribute', link: '/contributing' },
        ],
      },
    ],
    footer: {
      message: 'Program code is licensed under Apache-2.0. Advisory data has separate terms.',
    },
  },
});
