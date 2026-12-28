import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  linkSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  symlinkSync,
  utimesSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { afterEach, expect, it } from 'vitest';
import { archiveDirectory } from './portable-archive.ts';

const temporary: string[] = [];
const label = 'reachscope-0.1.0';
function stage() {
  const dir = mkdtempSync(join(tmpdir(), 'reachscope archive '));
  temporary.push(dir);
  mkdirSync(join(dir, label));
  return dir;
}
afterEach(() => {
  for (const root of temporary.splice(0)) rmSync(root, { recursive: true, force: true });
});

it('packs equivalent trees identically across paths, creation order, times and modes', async () => {
  const paths = [
    'LICENSE',
    'node_modules/@example/tool/notice.txt',
    'node_modules/@example/tool/lib/program',
    'reachscope.mjs',
    'docs/A file.txt',
    'docs/' + 'long-path-'.repeat(8) + '/index.js',
  ];
  async function pack(order: string[], stamp: number, mode: number) {
    const dir = stage();
    for (const name of order) {
      const file = join(dir, label, name);
      mkdirSync(join(file, '..'), { recursive: true });
      writeFileSync(file, 'example ' + name);
      chmodSync(file, mode);
      utimesSync(file, stamp, stamp);
    }
    const archive = await archiveDirectory(
      dir,
      label,
      new Set(['node_modules/@example/tool/lib/program']),
    );
    expect(statSync(join(dir, label, 'LICENSE')).mtimeMs).toBe(stamp * 1_000);
    const extracted = join(dir, 'extracted');
    mkdirSync(extracted);
    execFileSync('tar', ['-xzf', archive, '-C', extracted]);
    for (const file of paths)
      expect(readFileSync(join(extracted, label, file), 'utf8')).toBe('example ' + file);
    return readFileSync(archive);
  }
  const first = await pack(paths, 1671234567, 0o600);
  const second = await pack(paths.toReversed(), 1751234567, 0o755);
  expect(first.equals(second)).toBe(true);
  expect(first.readUInt32LE(4)).toBe(0);
  expect(first[9]).toBe(255);
  const data = gunzipSync(first);
  expect(data.toString('ascii')).not.toContain('xattr');
  const octal = (pos: number, n: number) =>
    Number.parseInt(data.toString('ascii', pos, pos + n), 8);
  let entries = 0;
  for (let off = 0; data[off]; off += 512 + Math.ceil(octal(off + 124, 12) / 512) * 512) {
    if (data.toString('ascii', off + 156, off + 157) === '0') {
      const file = data.toString('ascii', off, off + 100).split('\0')[0] ?? '';
      expect(octal(off + 100, 8), file).toBe(
        file.endsWith('reachscope.mjs') || file.endsWith('/program') ? 0o755 : 0o644,
      );
    }
    expect(octal(off + 108, 8)).toBe(0);
    expect(octal(off + 116, 8)).toBe(0);
    expect(octal(off + 136, 12)).toBe(0);
    expect(['0', '5']).toContain(data.toString('ascii', off + 156, off + 157));
    entries++;
  }
  expect(entries).toBeGreaterThan(paths.length);
  expect(data.subarray(-1024).equals(Buffer.alloc(1024))).toBe(true);
});
it('preserves long UTF-8 paths, empty entries, aligned blocks and partial blocks', async () => {
  const dir = stage();
  const folder = 'test-' + '字'.repeat(26);
  const target = join(dir, label, folder);
  mkdirSync(target);
  const sizes = [0, 511, 512, 513];
  for (const n of sizes) writeFileSync(join(target, 'file-' + n), Buffer.alloc(n, 230));
  const archive = await archiveDirectory(dir, label);
  const out = join(dir, 'out');
  mkdirSync(out);
  execFileSync('tar', ['-xzf', archive, '-C', out]);
  for (const n of sizes)
    expect(readFileSync(join(out, label, folder, 'file-' + n)).equals(Buffer.alloc(n, 230))).toBe(
      true,
    );
});
it('rejects a name that will not fit ustar without truncating it', async () => {
  const dir = stage();
  writeFileSync(join(dir, label, '字'.repeat(34)), 'sample');
  await expect(archiveDirectory(dir, label)).rejects.toThrow(/ustar/i);
  expect(existsSync(join(dir, label + '-offline.tar.gz'))).toBe(false);
});
it('rejects hard links and keeps existing files intact', async () => {
  const dir = stage();
  const outside = join(dir, 'original');
  writeFileSync(outside, 'sample');
  linkSync(outside, join(dir, label, 'inside'));
  await expect(archiveDirectory(dir, label)).rejects.toThrow(/link|regular/i);
  expect(readFileSync(outside, 'utf8')).toBe('sample');
});
it.skipIf(process.platform === 'win32')(
  'rejects symlinks before modifying linked files',
  async () => {
    const dir = stage();
    const outside = join(dir, 'outside');
    writeFileSync(outside, 'original');
    symlinkSync(outside, join(dir, label, 'symlink'));
    await expect(archiveDirectory(dir, label)).rejects.toThrow(/link|regular/i);
    expect(readFileSync(outside, 'utf8')).toBe('original');
  },
);
