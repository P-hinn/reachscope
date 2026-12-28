import { createWriteStream, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { createGzip } from 'node:zlib';

const blockSize = 512;

// Only the two entry types in a staged kit. See the POSIX ustar field layout
// at https://www.gnu.org/software/tar/manual/html_node/Standard.html
function header(path: string, directory: boolean, executable: boolean, size: number) {
  const block = Buffer.alloc(blockSize);
  let split = -1;
  if (Buffer.byteLength(path) > 100) {
    for (let i = path.lastIndexOf('/'); i > 0; i = path.lastIndexOf('/', i - 1)) {
      if (Buffer.byteLength(path.slice(i + 1)) > 100) break;
      if (Buffer.byteLength(path.slice(0, i)) <= 155) {
        split = i;
        break;
      }
    }
    if (split < 0) throw new Error('Path exceeds ustar field limits: ' + path);
    block.write(path.slice(0, split), 345);
  }
  block.write(path.slice(split + 1), 0);
  function octal(offset: number, width: number, number: number) {
    const digits = number.toString(8).padStart(width - 1, '0');
    if (digits.length >= width) throw new Error('Value exceeds ustar field limits: ' + path);
    block.write(digits, offset, 'ascii');
  }
  octal(100, 8, directory || executable ? 0o755 : 0o644);
  for (const offset of [108, 116, 329, 337]) octal(offset, 8, 0);
  octal(124, 12, size);
  octal(136, 12, 0);
  block.fill(0x20, 148, 156);
  block.write(directory ? '5' : '0', 156);
  block.write('ustar', 257, 'ascii');
  block.write('00', 263, 'ascii');
  // The checksum covers eight spaces and is stored as six digits, NUL, space.
  octal(
    148,
    7,
    block.reduce((sum, byte) => sum + byte, 0),
  );
  block[154] = 0;
  return block;
}

// Node's gzip header has no header checksum. RFC 1952 defines 255 as an
// unspecified operating system. The native zlib default depends on the host.
async function* portableGzip(source: AsyncIterable<Buffer>) {
  let offset = 0;
  for await (const chunk of source) {
    if (offset <= 9 && offset + chunk.length > 9) chunk[9 - offset] = 255;
    offset += chunk.length;
    yield chunk;
  }
}

/** Package the private staging tree without changing its metadata or following links. */
export async function archiveDirectory(
  stage: string,
  label: string,
  binaries: ReadonlySet<string> = new Set(),
) {
  if (!/^reachscope-\d+\.\d+\.\d+$/.test(label)) throw new Error('Invalid release directory');
  const files = [label];
  const entries: { name: string; bytes: Buffer; size: number; directory: boolean }[] = [];
  for (const name of files) {
    const path = join(stage, name);
    const stat = lstatSync(path);
    const directory = stat.isDirectory();
    if (directory) {
      for (const child of readdirSync(path)) files.push(name + '/' + child);
    } else if (!stat.isFile() || stat.nlink !== 1 || name === label) {
      throw new Error('Expected regular files without links in the staged release: ' + name);
    }
    const executable =
      name === label + '/reachscope.mjs' || binaries.has(name.slice(label.length + 1));
    const size = directory ? 0 : stat.size;
    entries.push({ name, bytes: header(name, directory, executable, size), size, directory });
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name === b.name ? 0 : 1));
  function* blocks() {
    for (const entry of entries) {
      yield entry.bytes;
      if (entry.directory) continue;
      const data = readFileSync(join(stage, entry.name));
      if (data.length !== entry.size) throw new Error('Staged file changed: ' + entry.name);
      if (data.length) yield data;
      const remainder = data.length % blockSize;
      if (remainder) yield Buffer.alloc(blockSize - remainder);
    }
    yield Buffer.alloc(2 * blockSize);
  }
  const file = join(stage, label + '-offline.tar.gz');
  await pipeline(blocks(), createGzip(), portableGzip, createWriteStream(file, { flags: 'wx' }));
  return file;
}
