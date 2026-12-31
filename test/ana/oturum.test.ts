import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
vi.mock('electron', () => ({ default: {}, app: {}, BrowserWindow: class {}, ipcMain: {}, session: {}, protocol: {}, net: {}, powerSaveBlocker: {}, utilityProcess: {}, MessageChannelMain: class {} }));
import { izEkle } from '../../src/cekirdek/islemler.ts';
import { bosProjeyiSil, Oturum, projeOzeti } from '../../src/ana/oturum.ts';

let kok = '';
beforeEach(() => { kok = fs.mkdtempSync(path.join(os.tmpdir(), 'resona-oturum-')); });
afterEach(() => fs.rmSync(kok, { recursive: true, force: true, maxRetries: 5 }));
const kur = (ad: string): Oturum => Oturum.yeni(kok, ad, { mainKlasor: '', yedek: null, yay: () => {}, miks: () => {} });

test('yalnız o anda kurulan ve hiç dokunulmamış proje boş sayılır', async () => {
  const a = kur('a'); expect(a.bosKuruldu).toBe(true); await a.islemUygula(izEkle(a.proje, 'İz')!); expect(a.bosKuruldu).toBe(false); await a.kapat();
  const b = kur('b'); b.nokta('Elle'); expect(b.bosKuruldu).toBe(false); await b.kapat();
  fs.mkdirSync(path.join(kok, 'c')); const c = kur('c'); expect(c.bosKuruldu).toBe(false); await c.kapat();
  const d = kur('d'), klasor = d.klasor; await d.kapat(); expect(d.bosKuruldu).toBe(false); const e = Oturum.oku(klasor, { mainKlasor: '', yedek: null, yay: () => {}, miks: () => {} }); expect(e.bosKuruldu).toBe(false); await e.kapat();
});
test('projeyle birlikte paylaşılan özete bu bilgisayarın yolu yazılmaz, listede yol yine görünür', async () => {
  const a = kur('a'); await a.kapat();
  expect(fs.readFileSync(path.join(a.klasor, 'onbellek', 'ozet.json'), 'utf8')).not.toContain(JSON.stringify(kok).slice(1, -1));
  expect(projeOzeti(a.klasor, null)?.yol).toBe(a.klasor);
});
test('boş proje silinir; içinde kayıt, medya ya da yabancı dosya varsa dokunulmaz', async () => {
  const a = kur('a'); await a.kapat(); expect(bosProjeyiSil(a.klasor)).toBe(true); expect(fs.existsSync(a.klasor)).toBe(false);
  for (const y of ['medya/kayit/x.wav', 'medya/video/x.mp4', 'cop/x', 'not.txt', 'onbellek/alt/x']) {
    const b = kur('b'), d = path.join(b.klasor, y); await b.kapat(); fs.mkdirSync(path.dirname(d), { recursive: true }); fs.writeFileSync(d, 'x');
    expect(bosProjeyiSil(b.klasor), y).toBe(false); expect(fs.existsSync(d)).toBe(true);
  }
});
test('MP4 olmayan video eklenince önce dönüştürmek gerektiği söylenir', async () => {
  const o = kur('a'), y = (ad: string): string => { const d = path.join(kok, ad); fs.writeFileSync(d, Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4, 5, 6, 7, 8])); return d; };
  for (const [ad, tur] of [['f.mkv', null], ['f.AVI', null], ['f.webm', 'video'], ['f.wmv', 'ses']] as const) await expect(o.ekle(y(ad), tur), ad).rejects.toThrow(`“${ad}” bu hâliyle açılmaz. Önce MP4’e (H.264) dönüştür`);
  await expect(o.ekle(y('f.mov'), null)).rejects.toThrow(/Adı \.mov/); await expect(o.ekle(y('f.txt'), null)).rejects.toThrow(/dosya türü/); expect(o.proje.medya).toHaveLength(0); await o.kapat();
});
test('proje açılırken yarım kalan paket klasörü süpürülür; yalnız bakmak için açılan projede kalır', async () => {
  const a = kur('a'), ara = path.join(a.klasor, 'medya', `.paket-${crypto.randomUUID()}`); await a.kapat(); fs.mkdirSync(ara); fs.writeFileSync(path.join(ara, `${crypto.randomUUID()}.mp4`), 'x');
  const s = Oturum.oku(a.klasor, { mainKlasor: '', yedek: null, yay: () => {}, miks: () => {} }); s.depo.salt = 'x'; await s.basla(); expect(fs.existsSync(ara)).toBe(true); s.depo.salt = null; await s.kapat();
  const b = Oturum.oku(a.klasor, { mainKlasor: '', yedek: null, yay: () => {}, miks: () => {} }); await b.basla(); expect(fs.existsSync(ara)).toBe(false); await b.kapat();
});
