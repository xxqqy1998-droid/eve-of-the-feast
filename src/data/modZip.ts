import type { DessertModPackage, ModManifestDef } from './modTypes';

export interface ZipFileEntry {
  path: string;
  bytes: Uint8Array;
}

const LOCAL_SIGNATURE = 0x04034b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const END_SIGNATURE = 0x06054b50;
const LOCAL_SIZE = 30;
const CENTRAL_SIZE = 46;
const END_SIZE = 22;
const MAX_UINT16 = 0xffff;
const MAX_UINT32 = 0xffffffff;
const UTF8_FLAG = 1 << 11;
const DATA_DESCRIPTOR_FLAG = 1 << 3;

const encoder = new TextEncoder();
const decoder = new TextDecoder();
const pathDecoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

const crcTable = Uint32Array.from({ length: 256 }, (_, byte) => {
  let crc = byte;
  for (let bit = 0; bit < 8; bit++) {
    crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  return crc;
});

function crc32(bytes: Uint8Array): number {
  let crc = MAX_UINT32;
  for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
  return (crc ^ MAX_UINT32) >>> 0;
}

function normalizePath(path: string): string {
  const slashed = path.replace(/\\/g, '/');
  const parts = slashed.split('/').filter((part) => part !== '' && part !== '.');
  if (slashed.startsWith('/') || /^[a-z]:/i.test(parts[0] ?? '') ||
      parts.includes('..') || slashed.includes('\0')) {
    throw new Error('Unsafe ZIP path: ' + path);
  }
  return parts.join('/');
}

function isMetadata(path: string): boolean {
  const parts = path.split('/');
  const filename = parts.pop();
  return parts.includes('__MACOSX') || filename === '.DS_Store';
}

function findEnd(view: DataView): number {
  const start = view.byteLength - END_SIZE;
  const limit = Math.max(0, start - MAX_UINT16);
  for (let offset = start; offset >= limit; offset--) {
    if (view.getUint32(offset, true) === END_SIGNATURE &&
        offset + END_SIZE + view.getUint16(offset + 20, true) === view.byteLength) {
      return offset;
    }
  }
  throw new Error('Missing ZIP end of central directory');
}

async function inflateRaw(compressed: Uint8Array, expectedSize: number): Promise<Uint8Array> {
  let stream: DecompressionStream | undefined;
  if (typeof DecompressionStream !== 'undefined') {
    try {
      stream = new DecompressionStream('deflate-raw');
    } catch (error) {
      if (!(error instanceof TypeError || error instanceof RangeError)) throw error;
    }
  }

  if (!stream) {
    const runtime = globalThis as typeof globalThis & { process?: { versions?: { node?: string } } };
    if (!runtime.process?.versions?.node) throw new Error('Raw DEFLATE is unavailable in this runtime');
    // Resolve the built-in only in Node so browser builds do not bundle it.
    const moduleName = 'node:zlib';
    const zlib = await import(/* @vite-ignore */ moduleName) as {
      inflateRawSync: (input: Uint8Array, options: { maxOutputLength: number }) => Uint8Array;
    };
    return new Uint8Array(zlib.inflateRawSync(compressed, { maxOutputLength: Math.max(1, expectedSize) }));
  }

  const reader = new Blob([new Uint8Array(compressed)]).stream().pipeThrough(stream).getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > expectedSize) {
        await reader.cancel();
        throw new Error('DEFLATE output exceeds the declared ZIP entry size');
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  const output = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}

export async function readZipEntries(buffer: ArrayBuffer | Uint8Array): Promise<ZipFileEntry[]> {
  const archive = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const view = new DataView(archive.buffer, archive.byteOffset, archive.byteLength);
  const end = findEnd(view);
  const count = view.getUint16(end + 10, true);
  if (view.getUint16(end + 4, true) !== 0 || view.getUint16(end + 6, true) !== 0 ||
      view.getUint16(end + 8, true) !== count) {
    throw new Error('Multi-disk ZIP archives are unsupported');
  }

  const centralSize = view.getUint32(end + 12, true);
  const centralOffset = view.getUint32(end + 16, true);
  const centralEnd = centralOffset + centralSize;
  if (centralEnd !== end || count * CENTRAL_SIZE > centralSize) {
    throw new Error('Invalid ZIP central directory bounds');
  }

  const entries: ZipFileEntry[] = [];
  const seen = new Set<string>();
  let offset = centralOffset;
  for (let index = 0; index < count; index++) {
    if (offset + CENTRAL_SIZE > centralEnd || view.getUint32(offset, true) !== CENTRAL_SIGNATURE) {
      throw new Error('Invalid ZIP central directory entry');
    }
    const flags = view.getUint16(offset + 8, true);
    const method = view.getUint16(offset + 10, true);
    const checksum = view.getUint32(offset + 16, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const size = view.getUint32(offset + 24, true);
    const nameSize = view.getUint16(offset + 28, true);
    const nameStart = offset + CENTRAL_SIZE;
    const disk = view.getUint16(offset + 34, true);
    const local = view.getUint32(offset + 42, true);
    offset = nameStart + nameSize + view.getUint16(offset + 30, true) + view.getUint16(offset + 32, true);
    if (offset > centralEnd || disk !== 0) throw new Error('Invalid ZIP central directory entry');

    const archivedName = pathDecoder.decode(archive.subarray(nameStart, nameStart + nameSize));
    const path = normalizePath(archivedName);
    if (!path || /[\\/]$/.test(archivedName) || isMetadata(path)) continue;
    if (seen.has(path)) throw new Error('Duplicate ZIP path: ' + path);
    seen.add(path);

    if ((flags & 1) !== 0) throw new Error('Encrypted ZIP entries are unsupported: ' + path);
    if (method !== 0 && method !== 8) throw new Error('Unsupported ZIP compression method: ' + method);
    if (local + LOCAL_SIZE > centralOffset || view.getUint32(local, true) !== LOCAL_SIGNATURE) {
      throw new Error('Invalid ZIP local header for ' + path);
    }
    const localNameStart = local + LOCAL_SIZE;
    const localNameSize = view.getUint16(local + 26, true);
    const dataStart = localNameStart + localNameSize + view.getUint16(local + 28, true);
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > centralOffset || localNameSize !== nameSize ||
        view.getUint16(local + 6, true) !== flags || view.getUint16(local + 8, true) !== method ||
        pathDecoder.decode(archive.subarray(localNameStart, localNameStart + localNameSize)) !== archivedName) {
      throw new Error('Inconsistent ZIP local header for ' + path);
    }
    if (!(flags & DATA_DESCRIPTOR_FLAG) && (view.getUint32(local + 14, true) !== checksum ||
        view.getUint32(local + 18, true) !== compressedSize || view.getUint32(local + 22, true) !== size)) {
      throw new Error('Inconsistent ZIP CRC or sizes for ' + path);
    }
    const compressed = archive.subarray(dataStart, dataEnd);
    const bytes = method === 0 ? new Uint8Array(compressed) : await inflateRaw(compressed, size);
    if (bytes.byteLength !== size) throw new Error('Incorrect ZIP entry size for ' + path);
    if (crc32(bytes) !== checksum) throw new Error('ZIP CRC-32 mismatch for ' + path);
    entries.push({ path, bytes });
  }
  if (offset !== centralEnd) throw new Error('Incorrect ZIP central directory size');
  return entries;
}

export async function buildZipArchive(entries: ZipFileEntry[]): Promise<Uint8Array> {
  if (entries.length > MAX_UINT16) throw new Error('Too many entries for a standard ZIP archive');
  let localSize = 0;
  let centralSize = 0;
  const seen = new Set<string>();
  const files = entries.map(({ path, bytes }) => {
    const normalized = normalizePath(path);
    if (!normalized || /[\\/]$/.test(path)) throw new Error('Expected a ZIP file path: ' + path);
    if (seen.has(normalized)) throw new Error('Duplicate ZIP path: ' + normalized);
    seen.add(normalized);
    const name = encoder.encode(normalized);
    if (name.byteLength > MAX_UINT16) throw new Error('ZIP path is too long: ' + path);

    const offset = localSize;
    localSize += LOCAL_SIZE + name.byteLength + bytes.byteLength;
    centralSize += CENTRAL_SIZE + name.byteLength;
    if (localSize + centralSize + END_SIZE > MAX_UINT32) throw new Error('ZIP archive is too large');
    return { name, bytes, offset, checksum: crc32(bytes) };
  });

  const archive = new Uint8Array(localSize + centralSize + END_SIZE);
  const view = new DataView(archive.buffer);
  let central = localSize;
  for (const { name, bytes, offset, checksum } of files) {
    view.setUint32(offset, LOCAL_SIGNATURE, true);
    view.setUint16(offset + 4, 20, true);
    view.setUint16(offset + 6, UTF8_FLAG, true);
    view.setUint16(offset + 12, 0x21, true); // DOS date for 1980-01-01.
    view.setUint32(offset + 14, checksum, true);
    view.setUint32(offset + 18, bytes.byteLength, true);
    view.setUint32(offset + 22, bytes.byteLength, true);
    view.setUint16(offset + 26, name.byteLength, true);
    archive.set(name, offset + LOCAL_SIZE);
    archive.set(bytes, offset + LOCAL_SIZE + name.byteLength);

    view.setUint32(central, CENTRAL_SIGNATURE, true);
    view.setUint16(central + 4, 20, true);
    view.setUint16(central + 6, 20, true);
    view.setUint16(central + 8, UTF8_FLAG, true);
    view.setUint16(central + 14, 0x21, true);
    view.setUint32(central + 16, checksum, true);
    view.setUint32(central + 20, bytes.byteLength, true);
    view.setUint32(central + 24, bytes.byteLength, true);
    view.setUint16(central + 28, name.byteLength, true);
    view.setUint32(central + 42, offset, true);
    archive.set(name, central + CENTRAL_SIZE);
    central += CENTRAL_SIZE + name.byteLength;
  }

  view.setUint32(central, END_SIGNATURE, true);
  view.setUint16(central + 8, files.length, true);
  view.setUint16(central + 10, files.length, true);
  view.setUint32(central + 12, centralSize, true);
  view.setUint32(central + 16, localSize, true);
  return archive;
}

const mimeTypes = new Map([
  ['png', 'image/png'],
  ['webp', 'image/webp'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['svg', 'image/svg+xml'],
  ['wav', 'audio/wav'],
  ['ogg', 'audio/ogg'],
  ['mp3', 'audio/mpeg'],
  ['json', 'application/json'],
  ['txt', 'text/plain'],
]);

export function guessMimeTypeFromPath(filePath: string): string {
  const extension = /\.([^.\\/]+)$/.exec(filePath)?.[1].toLowerCase();
  return (extension && mimeTypes.get(extension)) || 'application/octet-stream';
}

export function bytesToDataUrl(bytes: Uint8Array, mimeType: string): string {
  let binary = '';
  for (let offset = 0; offset < bytes.byteLength; offset += 8192) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 8192));
  }
  return 'data:' + mimeType + ';base64,' + btoa(binary);
}

function bytesFromDataUrl(dataUrl: string, path: string): Uint8Array {
  const match = /^data:[^,]+;base64,(.*)$/is.exec(dataUrl);
  if (!match) throw new Error('Expected a base64 data URL for ' + path);
  try {
    return Uint8Array.from(atob(match[1]), (char) => char.charCodeAt(0));
  } catch (error) {
    throw new Error('Invalid base64 asset data for ' + path, { cause: error });
  }
}

function jsonEntry(path: string, data: unknown): ZipFileEntry {
  return { path, bytes: encoder.encode(JSON.stringify(data)) };
}

function definitionEntries(folder: string, definitions: { id: string }[], suffix = '.json'): ZipFileEntry[] {
  return definitions.map((definition) => {
    if (!definition.id || /[\\/\0]/.test(definition.id) || definition.id === '..' || definition.id === '.') {
      throw new Error('Invalid mod definition ID: ' + definition.id);
    }
    return jsonEntry(folder + '/' + definition.id + suffix, definition);
  });
}

export async function exportModPackageToZip(pkg: DessertModPackage): Promise<Uint8Array> {
  const entries = [
    jsonEntry('manifest.json', { ...pkg.manifest, formatVersion: 1 }),
    ...definitionEntries('operators', pkg.operators),
    ...definitionEntries('rigs', pkg.rigs, '.rig.json'),
    ...definitionEntries('banners', pkg.banners),
    ...definitionEntries('stages', pkg.stages),
  ];
  if (pkg.skillBlocks) entries.push(jsonEntry('skillBlocks.json', pkg.skillBlocks));
  if (pkg.talentBlocks) entries.push(jsonEntry('talentBlocks.json', pkg.talentBlocks));
  for (const [path, dataUrl] of Object.entries(pkg.assetDataUrls ?? {})) {
    entries.push({ path, bytes: bytesFromDataUrl(dataUrl, path) });
  }
  return buildZipArchive(entries);
}

function parseJson<T>(entry: ZipFileEntry): T {
  try {
    return JSON.parse(decoder.decode(entry.bytes)) as T;
  } catch (error) {
    throw new Error('Invalid JSON in ' + entry.path, { cause: error });
  }
}

export function assembleModPackageFromEntries(entries: ZipFileEntry[]): DessertModPackage {
  const files = new Map(entries.map((entry) => [normalizePath(entry.path), entry]));
  const bundleFile = files.get('mod.json') ?? files.get('package.json');
  const bundle = bundleFile && parseJson<DessertModPackage>(bundleFile);
  const manifestFile = files.get('manifest.json');
  const manifest = bundle?.manifest ?? (manifestFile &&
    parseJson<ModManifestDef & { formatVersion?: number }>(manifestFile));
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new Error('Missing mod manifest. Include manifest.json or a manifest in mod.json or package.json.');
  }
  // The segmented manifest carries the package format alongside its own fields.
  const { formatVersion, ...manifestFields } = manifest as ModManifestDef & { formatVersion?: number };
  if ((bundle?.formatVersion ?? formatVersion ?? 1) !== 1) {
    throw new Error('Unsupported mod package format version');
  }

  for (const path of ['mod.json', 'package.json', 'manifest.json']) files.delete(path);
  const readDefinitions = <T>(pattern: RegExp): T[] => {
    const definitions: T[] = [];
    for (const [path, entry] of files) {
      if (pattern.test(path)) {
        definitions.push(parseJson<T>(entry));
        files.delete(path);
      }
    }
    return definitions;
  };
  const operators = readDefinitions<DessertModPackage['operators'][number]>(/^operators\/[^/]+\.json$/);
  const rigs = readDefinitions<DessertModPackage['rigs'][number]>(/^rigs\/[^/]+\.json$/);
  const banners = readDefinitions<DessertModPackage['banners'][number]>(/^banners\/[^/]+\.json$/);
  const stages = readDefinitions<DessertModPackage['stages'][number]>(/^stages\/[^/]+\.json$/);

  const readBlocks = <T>(path: string): T | undefined => {
    const entry = files.get(path);
    files.delete(path);
    return entry && parseJson<T>(entry);
  };
  const skillBlocks = readBlocks<DessertModPackage['skillBlocks']>('skillBlocks.json');
  const talentBlocks = readBlocks<DessertModPackage['talentBlocks']>('talentBlocks.json');
  const assetDataUrls = Object.fromEntries([
    ...Object.entries(bundle?.assetDataUrls ?? {}),
    ...Array.from(files, ([path, { bytes }]) => [path, bytesToDataUrl(bytes, guessMimeTypeFromPath(path))]),
  ]);

  return {
    formatVersion: 1,
    manifest: manifestFields,
    operators: bundle?.operators ?? operators,
    rigs: bundle?.rigs ?? rigs,
    banners: bundle?.banners ?? banners,
    stages: bundle?.stages ?? stages,
    ...((bundle?.skillBlocks ?? skillBlocks) && { skillBlocks: bundle?.skillBlocks ?? skillBlocks }),
    ...((bundle?.talentBlocks ?? talentBlocks) && { talentBlocks: bundle?.talentBlocks ?? talentBlocks }),
    ...((bundle?.assetDataUrls || files.size > 0) && { assetDataUrls }),
  };
}

export async function importModPackageFromZip(buffer: ArrayBuffer | Uint8Array): Promise<DessertModPackage> {
  const entries = await readZipEntries(buffer);
  return assembleModPackageFromEntries(entries);
}
