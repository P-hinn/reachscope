import { it, expect } from 'vitest';
import { analyzeFiles } from '@reachscope/core';
import { clean, renderHtml, renderTerminal, renderSummary, semanticHtml } from '../src/index.js';

it('escapes hostile input and embeds no executable or remote resources', () => {
  const report = analyzeFiles({ 'attack.ts': "import {go} from 'ink'; go();" });
  report.diagnostics.push({
    code: 'DEMO',
    file: '<img src=x>',
    line: 1,
    column: 1,
    message: '</pre><script>alert("unsafe")</script>&\'',
  });
  const html = renderHtml(report);
  expect(html).toContain('&lt;script&gt;');
  expect(html).not.toMatch(/<(script|img|link)\b/i);
  expect(html).toContain("default-src 'none'");
  expect(renderSummary({ '<a>': '<b>' })).toContain('&lt;a&gt;');
  expect(renderTerminal(report, true)).toContain('\u001b[');
  expect(clean('\u001b[31mWarning\ntext\u0000')).toBe('Warning text ');
});

it('strips terminal styles and replaces each remaining control while retaining Unicode', () => {
  expect(clean('ページ🧪\u001b[1mtext\u001b[0m\r\n\t\u007f\u0085')).toBe('ページ🧪text     ');
  expect(clean('A'.repeat(50_000))).toHaveLength(50_000);
});
it('renders the schema version independently of data in the title and table', () => {
  const title = 'Local report · v1 <component>';
  const html = semanticHtml(title, ['Name'], [[title]], []);
  expect(html).toContain('<title>Local report · v1 &lt;component&gt; · ReachScope</title>');
  expect(html).toContain('<span>Local report · v2</span>');
  expect(html).toContain('<td>Local report · v1 &lt;component&gt;</td>');
  expect(renderSummary({ name: title })).toContain('<span>Local report · v1</span>');
});
