import { defineConfig } from 'vitepress';

export default defineConfig({
  title: 'ReachScope',
  description: 'Local semantic analysis and API change impact for TypeScript and JavaScript.',
  lang: 'en-US',
  outDir: './dist',
  cleanUrls: false,
  srcExclude: ['README.md'],
  head: [['link', { rel: 'icon', href: '/reachscope.svg' }]],
  themeConfig: {
    logo: '/reachscope.svg',
    search: { provider: 'local' },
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
