import { it, expect } from 'vitest';
import { analyzeFiles } from '@reachscope/core';
import { clean, renderHtml, renderTerminal, renderSummary } from '../src/index.js';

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
