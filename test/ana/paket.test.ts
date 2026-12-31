import fs from 'node:fs';
import path from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { paketAc, paketTani, paketYaz } from '../../src/ana/paket.ts';
import { projeKunyesi, projeOzeti } from '../../src/ana/oturum.ts';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { Depo } from '../../src/cekirdek/depo.ts';
import { gidisManifesti } from '../../src/cekirdek/paket.ts';
import { paketMi } from '../../src/cekirdek/yol.ts';
import { gecici, temizle, yeni } from './../cekirdek/uretec.ts';

vi.mock('electron', () => ({ app: { isPackaged: false, getPath: () => '' }, ipcMain: { handle: () => {} }, BrowserWindow: class {}, session: {}, protocol: {}, net: {}, utilityProcess: {}, MessageChannelMain: class {} }));
let k = '';
beforeEach(() => { k = gecici('ana-paket'); });
afterEach(() => temizle(k));
const yaz = async (ad: string): Promise<string> => { const y = path.join(k, ad); await paketYaz(y, { manifest: gidisManifesti(bosProje('Bölüm', 48000), { kisi: 'Ayşe', karakterler: [], video: false }, yeni(), new Date().toISOString(), null), dosyalar: [], notlar: [] }, new AbortController().signal, () => {}); return y; };

test('paket adıyla ve içeriğiyle tanınır', async () => {
  for (const a of ['a.resonapaket', 'A.RESONAPAKET', 'a.resonapaket.zip', 'a.resonapaket (1)', 'a.resonapaket(2).zip']) expect(paketMi(a), a).toBe(true);
  for (const a of ['a.resona', 'a.zip', 'resonapaket', 'a.resonapaket.exe']) expect(paketMi(a), a).toBe(false);
  const y = await yaz('a.zip');
  expect(await paketTani(y)).toBe('paket');
  expect((await paketAc(y)).manifest.proje.ad).toBe('Bölüm');
  fs.writeFileSync(path.join(k, 'b.wav'), 'RIFF');
  expect(await paketTani(path.join(k, 'b.wav'))).toBeNull();
  expect(await paketTani(path.join(k, 'yok.wav'))).toBeNull();
  expect(await paketTani('\\\\sunucu\\x\\a.resonapaket')).toMatchObject({ ileti: expect.stringContaining('bu bilgisayara kopyala') });
  expect(fs.readdirSync(k).sort()).toEqual(['a.zip', 'b.wav']);
});
test('bozuk paket sade iletiyle reddedilir', async () => {
  const y = await yaz('a.resonapaket'), b = fs.readFileSync(y);
  for (const [i, v] of [Buffer.alloc(0), Buffer.from('MZ'), b.subarray(0, b.length - 1), Buffer.concat([b, b])].entries()) { const d = path.join(k, `${i}.resonapaket`); fs.writeFileSync(d, v); await expect(paketAc(d)).rejects.toThrow(/eksik ya da bozuk/); }
  await expect(paketAc(path.join(k, 'yok.resonapaket'))).rejects.toThrow(/bulunamadı/);
});
test('vazgeçilen paket iz bırakmaz, üstüne yazılacak dosyayı bozmaz', async () => {
  const y = await yaz('a.resonapaket'), b = fs.readFileSync(y), v = path.join(k, 'v'), iptal = new AbortController();
  fs.writeFileSync(v, Buffer.alloc(5e6)); iptal.abort();
  await expect(paketYaz(y, { manifest: (await paketAc(y)).manifest, dosyalar: [{ yol: 'video/v.mp4', kaynak: v, boy: 5e6, beklenen: null, koy: () => {} }], notlar: [] }, iptal.signal, () => {})).rejects.toThrow('Vazgeçildi.');
  expect(fs.readFileSync(y).equals(b)).toBe(true);
  expect(fs.readdirSync(k).sort()).toEqual(['a.resonapaket', 'v']);
});
test('eski özet dosyası geçerli kalır, proje kimliği yine de bulunur', () => {
  const d = Depo.olustur(path.join(k, 'p'), 'P', 48000), { id } = d.proje; d.kapat();
  expect(projeOzeti(path.join(k, 'p'), null)).toMatchObject({ ad: 'P' });
  expect(projeKunyesi(path.join(k, 'p'))).toMatchObject({ id, bag: null });
  expect(projeKunyesi(k)).toBeNull();
});
