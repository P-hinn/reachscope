import { readFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir = new URL('../apps/explorer/dist/', import.meta.url);
const index = new URL('index.html', dir);
let html = readFileSync(index, 'utf8');
let scriptHash = '';
html = html.replace(
  /<script\b[^>]*\bsrc="(\.\/assets\/[^"]+\.js)"[^>]*><\/script>/g,
  (_match, path: string) => {
    const code = readFileSync(new URL(path, dir), 'utf8')
      .replace(/<\/script/gi, '<\\/script')
      .replace(/\r\n?/g, '\n');
    scriptHash = createHash('sha256').update(code).digest('base64');
    return '<script type="module">' + code + '</script>';
  },
);
html = html.replace(
  /<link\b[^>]*\bhref="(\.\/assets\/[^"]+\.css)"[^>]*>/g,
  (_match, path: string) => {
    const css = readFileSync(new URL(path, dir), 'utf8');
    if (/url\((?!["']?data:)/.test(css))
      throw new Error('Stylesheet refers to a non-embedded asset');
    return '<style>' + css + '</style>';
  },
);
if (!scriptHash || /<(?:script|link)\b[^>]+(?:src|href)="\.\/assets\//.test(html))
  throw new Error('Expected exactly one self-contained script');
const policy = `default-src 'none'; script-src 'sha256-${scriptHash}'; style-src 'unsafe-inline'; font-src data:; img-src data:; connect-src 'none'; form-action 'none'; base-uri 'none'`;
html = html.replace(
  '<head>',
  () => '<head><meta http-equiv="Content-Security-Policy" content="' + policy + '">',
);
// Keep font, icon, data and runtime notices with the self-contained HTML artifact.
const files = [
  '@fontsource-variable/geist',
  '@fontsource-variable/geist-mono',
  '@lucide/vue',
  'vue',
  'tailwindcss',
].map((name) => '../apps/explorer/node_modules/' + name + '/LICENSE');
files.push('../packages/shared/node_modules/zod/LICENSE', '../data/README.md', '../LICENSE');
const notices = files
  .map((file) => file + '\n' + readFileSync(new URL(file, import.meta.url), 'utf8'))
  .join('\n\n');
html = html.replace(
  '</body>',
  () =>
    '<template id="license-notices"><pre>' +
    notices.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
    '</pre></template></body>',
);
writeFileSync(index, html);
console.log(`Offline explorer · ${Math.round(Buffer.byteLength(html) / 1024)} KiB`);
