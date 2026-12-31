import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { kaynak, KARE } from './mp4-ornek.ts';

vi.mock('electron', () => ({ default: {}, app: {}, BrowserWindow: class {}, ipcMain: {}, session: {}, protocol: {}, net: {} }));
vi.mock('../../src/ana/kodlayici.ts', () => ({ kodla: async (g: { ses: AsyncIterable<Float32Array>; yaz(b: number[], v: Uint8Array): Promise<void> }) => {
  let n = 0; for await (const v of g.ses) n += v.length / 2;
  const p = Math.ceil((n + 1024) / 1024) + 1; await g.yaz(Array.from({ length: p }, () => 300), new Uint8Array(p * 300));
  return { tanim: Uint8Array.of(0x11, 0x90), atla: 1024 };
} }));
const { bitmisVideo, sesOrani } = await import('../../src/ana/bitmis-video.ts');

let k = '';
beforeEach(async () => { k = fs.mkdtempSync(path.join(os.tmpdir(), 'resona-bv-')); const x = kaynak({ boy: 5000 }); fs.writeFileSync(path.join(k, 'a.mp4'), await x.oku(0, x.boy)); });
afterEach(() => { vi.restoreAllMocks(); fs.rmSync(k, { recursive: true, force: true, maxRetries: 10, retryDelay: 50 }); });
const kalan = async (n: number): Promise<string[]> => { for (let i = 0; i < 40 && fs.readdirSync(k).length > n; i++) await new Promise(c => setTimeout(c, 50)); return fs.readdirSync(k).sort(); };
const wav = (yol: string, kare: number): void => { const b = Buffer.alloc(44 + kare * 8); b.write('RIFF', 0); b.writeUInt32LE(36 + kare * 8, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(3, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(48000, 24); b.writeUInt32LE(384000, 28); b.writeUInt16LE(8, 32); b.writeUInt16LE(32, 34); b.write('data', 36); b.writeUInt32LE(kare * 8, 40); fs.writeFileSync(yol, b); };
const girdi = (ek: object = {}) => { const miks = vi.fn(async (yol: string, bas: number, son: number) => { wav(yol, son - bas); return { tamam: true }; }); return { miks, kaynak: path.join(k, 'a.mp4'), hedef: path.join(k, 'b.mp4'), mainKlasor: k, projeOrani: 48000, bas: 0, iptal: new AbortController().signal, ilerle: () => {}, ...ek }; };

test('yer varsa dosya oluşur, geçici dosya kalmaz', async () => {
  const s = await bitmisVideo(girdi());
  expect(s.notlar).toEqual([]); expect(await kalan(2)).toEqual(['a.mp4', 'b.mp4']); expect(fs.statSync(path.join(k, 'b.mp4')).size).toBeGreaterThan(KARE * 5000);
});
test('diskte yer yoksa hiç başlamadan söyler', async () => {
  vi.spyOn(fs.promises, 'statfs').mockResolvedValue({ bavail: 10000, bsize: 4096 } as never);
  const g = girdi(); await expect(bitmisVideo(g)).rejects.toMatchObject({ kod: 'yerYok', message: expect.stringMatching(/GB boş yer/) });
  expect(g.miks).not.toHaveBeenCalled(); expect(await kalan(1)).toEqual(['a.mp4']);
});
test('disk yazarken dolarsa eski dosya durur, yarım dosya kalmaz', async () => {
  fs.writeFileSync(path.join(k, 'b.mp4'), 'eski');
  const ac = fs.promises.open;
  vi.spyOn(fs.promises, 'open').mockImplementation(async (...a: Parameters<typeof ac>) => { const d = await ac(...a); if (String(a[0]).endsWith('.yarim')) d.write = (async () => { throw Object.assign(new Error('dolu'), { code: 'ENOSPC' }); }) as never; return d; });
  await expect(bitmisVideo(girdi())).rejects.toMatchObject({ code: 'ENOSPC' });
  expect(await kalan(2)).toEqual(['a.mp4', 'b.mp4']); expect(fs.readFileSync(path.join(k, 'b.mp4'), 'utf8')).toBe('eski');
});
test('süreç kesilirse kalan eski geçici dosya silinir, yenisi ve başkasınınki durur', async () => {
  const eski = path.join(k, '.resona-0123abcd.yarim'), yeni = path.join(k, '.resona-0123abce.yarim'), baska = path.join(k, 'film.yarim');
  for (const y of [eski, yeni, baska]) fs.writeFileSync(y, 'x');
  for (const y of [eski, baska]) fs.utimesSync(y, new Date(0), new Date(0));
  await bitmisVideo(girdi());
  expect([eski, yeni, baska].map(y => fs.existsSync(y))).toEqual([false, true, true]);
});
test('videonun sesi yalnız 44,1 ya da 48 kHz olur', () => { expect([44100, 88200, 176400, 48000, 96000, 192000, 32000].map(sesOrani)).toEqual([44100, 44100, 44100, 48000, 48000, 48000, 48000]); });
