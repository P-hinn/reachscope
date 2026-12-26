import { stripVTControlCharacters, styleText } from 'node:util';
import { staticCaveat, UNKNOWN, type Inventory } from '@reachscope/shared';
import type { Report } from '@reachscope/core';

export function clean(value: string): string {
  return Array.from(stripVTControlCharacters(value))
    .map((char) => {
      const code = char.charCodeAt(0);
      return code < 32 || (code >= 127 && code <= 159) ? ' ' : char;
    })
    .join('');
}
export function renderTerminal(input: Inventory | Report, color = false): string {
  const report = 'inventory' in input ? input : undefined;
  const inventory = 'inventory' in input ? input.inventory : input;
  const title = (text: string) =>
    color ? styleText(['bold', 'cyan'], clean(text), { validateStream: false }) : clean(text);
  const lines = [
    title('ReachScope  /  ' + (report ? 'Advisories' : 'API inventory')),
    `${inventory.files.length} files · ${inventory.entries.length} observations · ${inventory.diagnostics.length} diagnostics`,
    '',
  ];
  if (report) {
    lines.push(
      `${report.database.source} · ${report.database.records} database records · ${report.advisories.length} matching records`,
    );
    if (report.database.source === 'BUNDLED_SAMPLE')
      lines.push('Limited sample. Import your own records for additional coverage.');
    for (const { advisory: a, declarations, functionEvidence, conflict } of report.advisories) {
      lines.push(
        '',
        title(a.advisoryId + '  ' + a.packageName + (conflict ? '  CONFLICT' : '')),
        clean(a.summary),
        clean(
          `  Aliases  ${a.aliases === UNKNOWN ? UNKNOWN : a.aliases.join(', ')} · fixed  ${a.fixedVersions === UNKNOWN ? UNKNOWN : a.fixedVersions.join(', ')}`,
        ),
        clean(
          `  ${a.quality} · ${a.verification} · modified ${a.modified} · withdrawn ${a.withdrawn}`,
        ),
      );
      for (const part of a.affected)
        lines.push(
          clean(
            '  Affected  ' +
              (part.ranges === UNKNOWN
                ? UNKNOWN
                : part.ranges.map((r) => r.type + ' ' + JSON.stringify(r.events)).join(', ')) +
              (part.versions !== UNKNOWN ? ' · versions ' + part.versions.join(', ') : ''),
          ),
        );
      for (const item of declarations)
        lines.push(clean(`  ${item.file}  ${item.range}  ${item.comparison}`));
      if (functionEvidence === UNKNOWN) lines.push('  Function metadata  UNKNOWN');
      else {
        a.affected.forEach((block, index) => {
          if (block.functions === UNKNOWN)
            lines.push(`  Block ${index + 1} · Function metadata UNKNOWN`);
        });
        for (const entry of functionEvidence)
          lines.push(
            clean(
              `  Block ${entry.block + 1} · ${entry.symbol}  ${entry.state}  ${entry.locations.map((l) => l.file + ':' + l.line + ':' + l.column).join(', ')}`,
            ),
          );
      }
      lines.push(
        clean('  Source  ' + (a.provenance['/advisoryId']?.source ?? UNKNOWN) + ' · ' + a.license),
      );
    }
    if (!report.advisories.length)
      lines.push('No package matches in this snapshot. Check data coverage.');
    lines.push('', title('API inventory'));
  }
  for (const entry of inventory.entries) {
    const pos = `${entry.file}:${entry.line}:${entry.column}`;
    lines.push(
      clean(
        `${entry.state.padEnd(21)} ${entry.packageName}  ${entry.symbol}  ${pos}  ${entry.kind} · ${entry.method} · ${entry.confidence}`,
      ),
    );
    if (entry.state === 'UNKNOWN' || entry.declaredRange)
      lines.push(
        clean('  ' + entry.reason + (entry.declaredRange ? ' ' + entry.declaredRange : '')),
      );
  }
  if (!inventory.entries.length) lines.push('No library bindings observed.');
  if (inventory.diagnostics.length) lines.push('', title('Diagnostics'));
  for (const d of inventory.diagnostics)
    lines.push(clean(`${d.file}:${d.line}:${d.column}  ${d.code}  ${d.message}`));
  lines.push('', report?.caveat ?? staticCaveat);
  return lines.join('\n') + '\n';
}

export * from './html.js';
