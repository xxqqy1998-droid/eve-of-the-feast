import { deflateRawSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { evaluateModFormula, ModFormulaError, validateModFormula } from '../modFormula';
import type { DessertModPackage } from '../modTypes';
import { createModOperatorScaffold } from '../officialCreationKit';
import { STAGES } from '../stages';
import {
  assembleModPackageFromEntries,
  buildZipArchive,
  exportModPackageToZip,
  importModPackageFromZip,
  readZipEntries,
} from '../modZip';

function buildDeflatedZip(entries: { path: string; bytes: Uint8Array }[]): Uint8Array {
  const encoder = new TextEncoder();
  const crcTable = Uint32Array.from({ length: 256 }, (_, byte) => {
    let crc = byte;
    for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    return crc;
  });
  const crc32 = (bytes: Uint8Array) => {
    let crc = 0xffffffff;
    for (const byte of bytes) crc = (crc >>> 8) ^ crcTable[(crc ^ byte) & 0xff];
    return (crc ^ 0xffffffff) >>> 0;
  };

  let localSize = 0;
  let centralSize = 0;
  const prepared = entries.map((e) => {
    const name = encoder.encode(e.path);
    const compressed = new Uint8Array(deflateRawSync(e.bytes));
    const checksum = crc32(e.bytes);
    const offset = localSize;
    localSize += 30 + name.byteLength + compressed.byteLength;
    centralSize += 46 + name.byteLength;
    return { name, raw: e.bytes, compressed, checksum, offset };
  });

  const out = new Uint8Array(localSize + centralSize + 22);
  const view = new DataView(out.buffer);
  let central = localSize;
  for (const item of prepared) {
    view.setUint32(item.offset, 0x04034b50, true);
    view.setUint16(item.offset + 4, 20, true);
    view.setUint16(item.offset + 6, 1 << 11, true);
    view.setUint16(item.offset + 8, 8, true); // deflate
    view.setUint32(item.offset + 14, item.checksum, true);
    view.setUint32(item.offset + 18, item.compressed.byteLength, true);
    view.setUint32(item.offset + 22, item.raw.byteLength, true);
    view.setUint16(item.offset + 26, item.name.byteLength, true);
    out.set(item.name, item.offset + 30);
    out.set(item.compressed, item.offset + 30 + item.name.byteLength);

    view.setUint32(central, 0x02014b50, true);
    view.setUint16(central + 4, 20, true);
    view.setUint16(central + 6, 20, true);
    view.setUint16(central + 8, 1 << 11, true);
    view.setUint16(central + 10, 8, true);
    view.setUint32(central + 16, item.checksum, true);
    view.setUint32(central + 20, item.compressed.byteLength, true);
    view.setUint32(central + 24, item.raw.byteLength, true);
    view.setUint16(central + 28, item.name.byteLength, true);
    view.setUint32(central + 42, item.offset, true);
    out.set(item.name, central + 46);
    central += 46 + item.name.byteLength;
  }
  view.setUint32(central, 0x06054b50, true);
  view.setUint16(central + 8, prepared.length, true);
  view.setUint16(central + 10, prepared.length, true);
  view.setUint32(central + 12, centralSize, true);
  view.setUint32(central + 16, localSize, true);
  return out;
}

describe('modFormula safe expression evaluator', () => {
  it('evaluates arithmetic, functions, unary ops, and declared variables accurately', () => {
    const val = evaluateModFormula('clamp(atk * (1.25 + elite * 0.2) - floor(def / 4), 100, 3000)', {
      atk: 600,
      elite: 2,
      def: 105,
    });
    expect(val).toBeCloseTo(600 * 1.65 - 26);
    expect(evaluateModFormula('-10 + round(max(1.2, 3.7))', {})).toBe(-6);
  });

  it('rejects reserved prototype tokens, syntax errors, and division by zero safely', () => {
    expect(validateModFormula('__proto__ + atk').valid).toBe(false);
    expect(validateModFormula('constructor + 1').valid).toBe(false);
    expect(validateModFormula('unknownVar + 1', ['atk', 'def']).valid).toBe(false);
    expect(validateModFormula('atk * (1 + 2').valid).toBe(false);
    expect(validateModFormula('x'.repeat(260)).valid).toBe(false);
    expect(evaluateModFormula('atk / zeroVar', { atk: 100, zeroVar: 0 }, 42)).toBe(42);
    expect(new ModFormulaError('x').name).toBe('ModFormulaError');
  });
});

describe('modZip archive import/export', () => {
  it('round-trips Store archives, decodes Deflate archives, and blocks unsafe paths', async () => {
    const encoder = new TextEncoder();
    const rawZip = await buildZipArchive([
      { path: 'manifest.json', bytes: encoder.encode('{"id":"demo","name":"甜品Mod"}') },
      { path: 'assets/图标.png', bytes: new Uint8Array([137, 80, 78, 71, 1, 2, 3, 4]) },
    ]);
    const readBack = await readZipEntries(rawZip);
    expect(readBack.map((e) => e.path)).toEqual(['manifest.json', 'assets/图标.png']);
    expect(Array.from(readBack[1].bytes)).toEqual([137, 80, 78, 71, 1, 2, 3, 4]);

    const deflatedZip = buildDeflatedZip([
      { path: 'manifest.json', bytes: encoder.encode('{"id":"deflate-mod","name":"Deflate"}') },
    ]);
    const deflatedRead = await readZipEntries(deflatedZip);
    expect(deflatedRead).toHaveLength(1);
    expect(new TextDecoder().decode(deflatedRead[0].bytes)).toContain('deflate-mod');

    await expect(
      buildZipArchive([{ path: '../escape.json', bytes: new Uint8Array([1]) }]),
    ).rejects.toThrow(/Unsafe ZIP path/);
  });

  it('round-trips a full DessertModPackage across ZIP export, import, and directory assembly', async () => {
    const op = createModOperatorScaffold({
      id: 'mod-op-mocha',
      name: '摩卡·千层',
      codename: 'MOCHA',
      role: 'caster',
    });
    const pngStub = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
    const pkg: DessertModPackage = {
      formatVersion: 1,
      manifest: {
        id: 'mod-mocha-bakery',
        name: '摩卡工坊扩展包',
        version: '1.0.0',
        author: 'Master',
        description: 'Testing full ZIP mod packaging',
        entryMode: 'custom_banner',
        permissionLevel: 'standard',
        createdAt: 1000,
        updatedAt: 1000,
      },
      operators: [op],
      rigs: [
        {
          id: 'rig-mod-mocha',
          name: '摩卡·千层',
          codename: 'MOCHA',
          motionTemplateId: 'motion-caster-incant',
          vfxPresetId: 'vfx-blueberry-starburst',
          motionParams: { tempoMultiplier: 1, bounceAmplitude: 1, swingAmplitude: 1 },
          fallbackCutoutId: 'blueberry',
        },
      ],
      banners: [
        {
          id: 'banner-mod-mocha',
          name: '浓醇摩卡精选池',
          subtitle: 'Mod UP',
          description: 'Mock banner',
          poolType: 'rate_up',
          unlockTicketCost: 1,
          singlePullCost: 180,
          tenPullCost: 1800,
          rateUpOperatorIds: [op.id],
          featuredRarity2Ids: [op.id],
          accentColor: '#8B5CF6',
        },
      ],
      stages: [{ ...STAGES[0], id: 'mod-stage-mocha-1', code: 'MOD-01' }],
      assetDataUrls: { 'assets/mocha_portrait.png': pngStub },
    };

    const zipBytes = await exportModPackageToZip(pkg);
    const imported = await importModPackageFromZip(zipBytes);
    expect(imported.manifest.id).toBe(pkg.manifest.id);
    expect(imported.operators.map((o) => o.id)).toEqual([op.id]);
    expect(imported.rigs.map((r) => r.id)).toEqual(['rig-mod-mocha']);
    expect(imported.banners.map((b) => b.id)).toEqual(['banner-mod-mocha']);
    expect(imported.stages.map((s) => s.id)).toEqual(['mod-stage-mocha-1']);
    expect(imported.assetDataUrls?.['assets/mocha_portrait.png']).toBe(pngStub);

    const dirEntries = await readZipEntries(zipBytes);
    const assembled = assembleModPackageFromEntries(dirEntries);
    expect(assembled.manifest.name).toBe('摩卡工坊扩展包');
  });
});
