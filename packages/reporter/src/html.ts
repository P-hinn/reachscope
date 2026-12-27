import { staticCaveat, UNKNOWN, type Inventory } from '@reachscope/shared';
import type { Report } from '@reachscope/core/contracts';

export function escapeHtml(value: unknown) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
const e = escapeHtml;

function table(headers: string[], rows: string[][]) {
  return `<div class="scroll"><table><thead><tr>${headers.map((h) => '<th scope="col">' + e(h) + '</th>').join('')}</tr></thead><tbody>${rows.map((row) => '<tr>' + row.map((value) => '<td>' + value + '</td>').join('') + '</tr>').join('')}</tbody></table></div>`;
}
const css = `
:root{color-scheme:light dark;--bg:#f6f7fa;--surface:white;--line:#dce1ea;--ink:#131c2c;--secondary:#536073;--accent:#036a64;--hint:#e3f5ef}
@media(prefers-color-scheme:dark){:root{--bg:#0e1014;--surface:#16191f;--line:#323740;--ink:#e7edf4;--secondary:#abb4c1;--accent:#6ddac0;--hint:#19362f}}
*{box-sizing:border-box}body{margin:0 auto;max-width:1300px;padding:42px 4%;background:var(--bg);color:var(--ink);font:14px/1.6 system-ui,sans-serif}
header{display:flex;align-items:center;justify-content:space-between;color:var(--secondary);border-bottom:1px solid var(--line);padding-bottom:18px}
header b{font-size:18px;letter-spacing:-.6px;color:var(--ink)}header b:before{content:'◎';color:var(--accent);margin-right:8px;font-size:22px}
h1{font-size:32px;line-height:1.15;letter-spacing:-1.1px;margin:36px 0 8px}h2{font-size:19px;margin:32px 0 12px;letter-spacing:-.45px}h3{margin:4px 0;font-size:16px}
p,small,footer{color:var(--secondary)}a{color:var(--accent)}aside{border-left:3px solid var(--accent);padding:10px 16px;margin:20px 0;background:var(--hint)}
.scroll,article{overflow:auto;background:var(--surface);border:1px solid var(--line);border-radius:11px}
article{margin:12px 0;padding:16px 20px;overflow-wrap:anywhere}table{border-collapse:collapse;font-size:13px;width:100%;text-align:left}
th{font-weight:550;color:var(--secondary);background:var(--bg);white-space:nowrap}td,th{padding:10px 14px;vertical-align:top}
td{border-top:1px solid var(--line);overflow-wrap:anywhere;min-width:106px}
code,pre{font:12px/1.6 ui-monospace,monospace;white-space:pre-wrap;overflow-wrap:anywhere}code{color:var(--accent)}
summary{cursor:pointer;color:var(--accent);font-weight:500}details{margin-top:5px}
footer{border-top:1px solid var(--line);margin-top:36px;padding:18px 0;font-size:12px}
@media print{body{padding:0;background:white;color:black}.scroll,article{overflow:visible}table{font-size:9px}td{min-width:0}tr{break-inside:avoid}}
`;

function shell(title: string, body: string) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${e(title)} · ReachScope</title><style>${css}</style></head>
<body><header><b>ReachScope</b><span>Local report · v1</span></header>
<main><h1>${e(title)}</h1>${body}</main><footer>ReachScope · Static evidence for manual review · No external assets</footer></body></html>\n`;
}
export function renderSummary(data: Record<string, unknown>, title = 'Database summary') {
  return shell(
    title,
    table(
      ['Field', 'Value'],
      Object.entries(data).map(([name, value]) => [e(name), e(value)]),
    ),
  );
}
export function renderHtml(input: Inventory | Report): string {
  const report = 'inventory' in input ? input : undefined;
  const inventory = 'inventory' in input ? input.inventory : input;
  const calls = inventory.entries.filter((entry) => entry.state === 'STATIC_CALL_OBSERVED').length;
  const parts = [
    `<p>${inventory.files.length} files · ${inventory.entries.length} observations · ${calls} static calls · ${inventory.diagnostics.length} diagnostics</p>`,
    `<aside>${e(report?.caveat ?? staticCaveat)}</aside>`,
  ];
  if (report) {
    parts.push(
      `<h2>${report.advisories.length} matching records</h2><p>${e(report.database.source)} · ${report.database.records} database records. ${report.database.source === 'BUNDLED_SAMPLE' ? 'This sample has limited coverage.' : ''}</p>`,
    );
    for (const { advisory: a, conflict, functionEvidence, declarations } of report.advisories) {
      parts.push(`<article><code>${e(a.advisoryId)} · ${e(a.packageName)}</code><h3>${e(a.summary)}</h3>
    <p>${e(a.quality)} · ${e(a.verification)} ${conflict ? '· CONFLICT' : ''} · Withdrawn ${e(a.withdrawn)} · Modified ${e(a.modified)}</p>
    <div>Aliases · ${e(a.aliases === UNKNOWN ? UNKNOWN : a.aliases.join(', '))}</div>
    <div>Fixed versions · ${e(a.fixedVersions === UNKNOWN ? UNKNOWN : a.fixedVersions.join(', '))}</div>
    <div>Declared · ${e(declarations.map((d) => d.file + ' ' + d.range + ' (' + d.comparison + ')').join(', ') || UNKNOWN)}</div>
    <div>Function metadata · ${e(functionEvidence === UNKNOWN ? UNKNOWN : functionEvidence.map((d) => 'Block ' + (d.block + 1) + ' · ' + d.symbol + ' (' + d.state + ')').join(', '))}</div>
    ${functionEvidence === UNKNOWN ? '' : a.affected.map((block, index) => (block.functions === UNKNOWN ? '<div>Block ' + (index + 1) + ' · Function metadata UNKNOWN</div>' : '')).join('')}
    <p>${e(a.license)} · ${e(a.attribution)}</p>
    <details><summary>Affected blocks, sources and field history</summary><pre>${e(JSON.stringify(a, null, 2))}</pre></details></article>`);
    }
    if (!report.advisories.length)
      parts.push('<p>No package matches in this snapshot. Review data coverage.</p>');
    parts.push('<h2>API inventory</h2>');
  }
  if (inventory.entries.length)
    parts.push(
      table(
        ['Package and symbol', 'State', 'Location', 'Evidence'],
        inventory.entries.map((entry) => [
          `<b>${e(entry.packageName)}</b><br><code>${e(entry.symbol)}</code>`,
          e(entry.state) + '<br><small>' + e(entry.kind) + '</small>',
          `<code>${e(entry.file)}:${entry.line}:${entry.column}</code>`,
          `${e(entry.method)} · ${e(entry.confidence)}<details><summary>Reason and limits</summary>${e(entry.reason)} ${e(entry.declaredRange ?? '')}<p>${e(entry.limitations.join(' '))}</p></details>`,
        ]),
      ),
    );
  else parts.push('<p>No library bindings observed.</p>');
  if (inventory.diagnostics.length)
    parts.push(
      '<h2>Diagnostics</h2>',
      table(
        ['Location', 'Code', 'Message'],
        inventory.diagnostics.map((d) => [
          e(d.file + ':' + d.line + ':' + d.column),
          e(d.code),
          e(d.message),
        ]),
      ),
    );
  return shell(report ? 'Advisory context' : 'API inventory', parts.join('\n'));
}

export function renderBenchmark(data: {
  corpusVersion: string;
  corpusSha256: string;
  metrics: Record<
    string,
    {
      precision: number | null;
      recall: number | null;
      f1: number | null;
      fp: number;
      fn: number;
      unknown: number;
    }
  >;
  cases: unknown[];
}) {
  const pct = (value: number | null) => (value === null ? 'n/a' : (100 * value).toFixed(2) + '%');
  return shell(
    'Synthetic benchmark',
    `<p>${e(data.corpusVersion)} · ${data.cases.length} cases · <code>${e(data.corpusSha256)}</code></p>
  <aside>Controlled synthetic programs only. These metrics do not estimate project risk.</aside>
  ${table(
    ['Method', 'Precision', 'Recall', 'F1', 'FP', 'FN', 'Unknown'],
    Object.entries(data.metrics).map(([name, m]) => [
      e(name),
      pct(m.precision),
      pct(m.recall),
      pct(m.f1),
      e(m.fp),
      e(m.fn),
      e(m.unknown),
    ]),
  )}
  <details><summary>Case-level decisions</summary><pre>${e(JSON.stringify(data.cases, null, 2))}</pre></details>`,
  );
}

export function semanticHtml(title: string, columns: string[], rows: string[][], notes: string[]) {
  return shell(
    title,
    notes.map((n) => '<p>' + e(n) + '</p>').join('') +
      table(
        columns,
        rows.map((row) => row.map(e)),
      ) +
      '<aside>' +
      e(staticCaveat) +
      '</aside>',
  ).replace('Local report · v1', 'Local report · v2');
}
