import { crc32, deflateRawSync } from 'node:zlib';

// Deterministic Deflate ZIP with explicit, portable allowlisted names.
// The date and offsets match the original single-file Yandex packager.
export function releaseZip(entries) {
  if (!Array.isArray(entries) || !entries.length || entries.length > 255) throw new RangeError('Unexpected ZIP entry count');
  const localChunks = [], centralChunks = [], used = new Set();
  let start = 0, centralSize = 0;
  for (const [path, content] of entries) {
    if (typeof path !== 'string' || path.length > 128 ||
        !/^[a-z0-9][a-z0-9-]*(?:[./][a-z0-9][a-z0-9-]*)*$/i.test(path) ||
        used.has(path.toLowerCase())) throw new RangeError('Unsafe or duplicate ZIP entry: ' + path);
    used.add(path.toLowerCase());
    const name = Buffer.from(path, 'ascii');
    const bytes = Buffer.from(content);
    if (bytes.length > 64 * 1024 * 1024) throw new RangeError('ZIP entry is too large');
    const deflated = deflateRawSync(bytes, { level: 9 });
    const sum = crc32(bytes);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(33, 12);
    local.writeUInt32LE(sum, 14);
    local.writeUInt32LE(deflated.length, 18);
    local.writeUInt32LE(bytes.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(33, 12);
    central.writeUInt32LE(sum, 16);
    central.writeUInt32LE(deflated.length, 20);
    central.writeUInt32LE(bytes.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(start, 42);
    localChunks.push(local, name, deflated);
    centralChunks.push(central, name);
    start += local.length + name.length + deflated.length;
    centralSize += central.length + name.length;
    if (start + centralSize > 0xffffffff) throw new RangeError('ZIP format limit exceeded');
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralSize, 12);
  end.writeUInt32LE(start, 16);
  return Buffer.concat([...localChunks, ...centralChunks, end]);
}
