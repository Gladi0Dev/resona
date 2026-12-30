import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Session } from 'electron';
import { expect, test } from 'vitest';
import { ad4, goruntuZamani, mp4Oku, sesYerleri, type Oku } from '../../src/ana/mp4.ts';
import { jetonlariSil, jetonVer, protokoluKur, sesiOrt } from '../../src/ana/protokol.ts';

const kutu = (ad: string, ...ic: Uint8Array[]): Uint8Array => { const n = ic.reduce((t, x) => t + x.length, 8), b = Buffer.alloc(n); b.writeUInt32BE(n); b.write(ad, 4, 'latin1'); let k = 8; for (const x of ic) { b.set(x, k); k += x.length; } return b; };
const u32 = (...l: number[]): Uint8Array => { const b = Buffer.alloc(l.length * 4); l.forEach((x, i) => b.writeUInt32BE(x >>> 0, i * 4)); return b; };
const yazi = (s: string): Uint8Array => Buffer.from(s, 'latin1');
const iz = (no: number, tur: string, stts: number[], bos = 0): Uint8Array => kutu('trak', kutu('tkhd', u32(0, 0, 0, no, 0, 0)), ...(bos ? [kutu('edts', kutu('elst', u32(0, 2, bos, -1, 0x10000, 4000, 0, 0x10000)))] : []), kutu('mdia', kutu('mdhd', u32(0, 0, 0, 1000, 4000)), kutu('hdlr', u32(0, 0), yazi(tur), u32(0)), kutu('minf', kutu('stbl', kutu('stts', u32(0, stts.length / 2, ...stts))))));
const dosya = (izler: Uint8Array[], ...ek: Uint8Array[]): Uint8Array => Buffer.concat([kutu('ftyp', yazi('isom')), kutu('mdat', yazi('trakmoov')), kutu('moov', kutu('mvhd', u32(0, 0, 0, 1000, 4000)), ...izler), ...ek]);
const oku = (b: Uint8Array): Oku => async (k, n) => b.subarray(k, k + n);
const traf = (no: number, bayrak: number): Uint8Array => kutu('traf', kutu('tfhd', u32(bayrak, no)));

test('ses izi örtülür, görüntü ve dosya boyu aynı kalır; hangi parçayla okunursa okunsun', async () => {
  const b = dosya([iz(1, 'vide', [100, 40]), iz(2, 'soun', [10, 100]), iz(3, 'soun', [10, 100])]), y = await sesYerleri(oku(b), b.length);
  expect(y.map(k => ad4(b, k))).toEqual(['trak', 'trak']);
  const tam = Uint8Array.from(b); sesiOrt(tam, 0, y);
  expect([...tam].filter((x, i) => x !== b[i])).toHaveLength(6);
  expect((await mp4Oku(oku(tam), tam.length)).izler.map(i => i.tur)).toEqual(['video']);
  expect((await mp4Oku(oku(b), b.length)).izler.map(i => i.tur)).toEqual(['video', 'ses', 'ses']);
  for (const n of [1, 3, 7, 64]) { const p: Uint8Array[] = []; for (let k = 0; k < b.length; k += n) { const t = Uint8Array.from(b.subarray(k, k + n)); sesiOrt(t, k, y); p.push(t); } expect(Buffer.concat(p).equals(tam)).toBe(true); }
});
test('parçalı dosyada sesin parçaları da örtülür; yeri öncekine bağlıysa dosyaya dokunulmaz', async () => {
  const b = dosya([iz(1, 'vide', []), iz(2, 'soun', [])], kutu('moof', traf(1, 0x020000), traf(2, 0x020000)), kutu('moof', traf(2, 0x020000), traf(1, 0x020000)));
  expect((await sesYerleri(oku(b), b.length)).map(k => ad4(b, k))).toEqual(['trak', 'traf', 'traf']);
  const g = dosya([iz(1, 'vide', []), iz(2, 'soun', [])], kutu('moof', traf(2, 0), traf(1, 0)));
  expect(await sesYerleri(oku(g), g.length)).toEqual([]);
});
test('yalnız ses, yalnız görüntü ve MP4 olmayan dosya olduğu gibi verilir', async () => {
  for (const b of [dosya([iz(1, 'soun', [10, 100])]), dosya([iz(1, 'vide', [100, 40])]), yazi('RIFF1234WAVEfmt 1234')]) expect(await sesYerleri(oku(b), b.length)).toEqual([]);
});
test('görüntünün kendiliğinden durduğu en uzun süre bulunur', async () => {
  const s = async (...a: [number[], number?]): ReturnType<typeof goruntuZamani> => { const b = dosya([iz(1, 'vide', ...a)]); return goruntuZamani(oku(b), b.length); };
  expect((await s([100, 40])).durgunSn).toBeCloseTo(0.04, 9);
  expect((await s([100, 40, 1, 5000, 50, 40])).durgunSn).toBeCloseTo(5, 9);
  const g = await s([100, 40], 3000);
  expect(g.durgunSn).toBeCloseTo(3.04, 9); expect(g.basSn).toBe(3); expect((await s([100, 40])).basSn).toBe(0);
});
test('bozuk videonun yerine sağlamı konunca ses izi yeni dosyadaki yerinden örtülür', async () => {
  const k = fs.mkdtempSync(path.join(os.tmpdir(), 'resona-goruntu-')), yol = path.join(k, 'v.mp4');
  let isle: (i: Request) => Promise<Response> = async () => new Response();
  try {
    protokoluKur({ protocol: { handle: (_: string, f: typeof isle) => { isle = f; } }, webRequest: { onBeforeRequest: () => {} } } as unknown as Session, { konak: 'uygulama', kok: k, tablo: {}, medya: true });
    const al = async (): Promise<Uint8Array> => { const y = await isle(new Request(`resona://uygulama/medya/${jetonVer(yol)}`)); expect(y.status).toBe(200); return new Uint8Array(await y.arrayBuffer()); };
    const tam = dosya([iz(1, 'vide', [100, 40]), iz(2, 'soun', [10, 100])]), uzun = dosya([iz(1, 'vide', [100, 40], 3000), iz(2, 'soun', [10, 100])]);
    for (const b of [tam.subarray(0, 60), tam, uzun]) {
      fs.writeFileSync(yol, b);
      const y = await al();
      expect(y.length).toBe(b.length);
      if (b.length > 60) expect((await mp4Oku(oku(y), y.length)).izler.map(i => i.tur)).toEqual(['video']);
    }
  } finally { jetonlariSil(); fs.rmSync(k, { recursive: true, force: true }); }
});
