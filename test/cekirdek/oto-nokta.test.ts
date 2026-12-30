import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeEach, expect, test, vi } from 'vitest';
import { gunlereBol } from '../../src/arayuz/mantik/yazim.ts';
import { Depo } from '../../src/cekirdek/depo.ts';
import { izDegistir, izEkle } from '../../src/cekirdek/islemler.ts';
import { seyrelt } from '../../src/cekirdek/otoNokta.ts';

const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'resona-oto-')), DK = 60_000, SAAT = 60 * DK, GUN = 24 * SAAT, BAS = new Date(2026, 5, 10, 14, 0).getTime();
afterAll(() => fs.rmSync(kok, { recursive: true, force: true }));
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(BAS); });
afterEach(() => vi.useRealTimers());
let no = 0;
const yer = (): string => path.join(kok, String(no++)), ad = (d: Depo): string => d.proje.izler[0]!.ad, yap = (d: Depo, a: string): void => { d.uygula(izDegistir(d.proje, d.proje.izler[0]!.id, { ad: a }, 'Ad')!); };
const kur = (k: string): Depo => { const d = Depo.olustur(k, 'x', 48000); d.uygula(izEkle(d.proje, 'ilk')!); return d; }, oto = (d: Depo): string[] => d.noktalar().filter(n => n.oto).map(n => n.ad);

test('seyreltme: yeni olanlar kalır, dün yarım saatte bir, geçen ay günde bir, gerisi gider', () => {
  const l = Array.from({ length: 45 * 24 * 6 }, (_, i) => ({ zaman: new Date(BAS - i * 10 * DK).toISOString() })), c = seyrelt(l, BAS), yas = c.map(x => BAS - Date.parse(x.zaman));
  expect(yas.filter(y => y < 2 * SAAT)).toHaveLength(12);
  expect(yas.filter(y => y >= 2 * SAAT && y < GUN).length).toBeGreaterThanOrEqual(44);
  expect(c.length).toBeLessThan(92);
  expect(yas.filter(y => y >= 2 * GUN && y < 29 * GUN).length).toBeGreaterThanOrEqual(26);
  expect(Math.max(...yas)).toBeLessThan(30 * GUN);
  expect(seyrelt(c, BAS)).toEqual(c);
  expect(seyrelt(l, BAS + 400 * GUN)).toHaveLength(5);
  expect(seyrelt([{ zaman: 'bozuk' }, { zaman: new Date(BAS + GUN).toISOString() }], BAS)).toHaveLength(1);
});

test('çalışırken on dakikada bir, kapatırken bir nokta konur; değişiklik yoksa konmaz', () => {
  const k = yer(); let d = kur(k);
  yap(d, 'a'); expect(oto(d)).toEqual([]);
  vi.setSystemTime(BAS + 11 * DK); yap(d, 'b'); expect(oto(d)).toEqual(['Çalışırken']);
  vi.setSystemTime(BAS + 15 * DK); yap(d, 'c'); expect(oto(d)).toHaveLength(1);
  d.kapat(); d = Depo.ac(k); expect(oto(d)).toEqual(['Çalışırken', 'Projeyi kapatırken']);
  vi.setSystemTime(BAS + 60 * DK); d.kapat(); d = Depo.ac(k); expect(oto(d)).toHaveLength(2);
  expect(d.noktayaDon(d.noktalar()[0]!.dosya)).toBe(true); expect(ad(d)).toBe('b'); expect(d.geriAd).toMatch(/^10\.06\.2026 14\.11 hâline dön$/);
  expect(d.geriAl()).toBe(true); expect(ad(d)).toBe('c'); d.kapat();
});

test('büyük işten ve geri dönmeden önce şimdiki hâl saklanır', () => {
  const d = kur(yer()); yap(d, 'önce'); expect(d.otoNokta('Sesi güzelleştirmeden önce')).toBe(true); expect(d.otoNokta('Sesi güzelleştirmeden önce')).toBe(false);
  yap(d, 'sonra'); expect(d.noktayaDon(d.noktalar()[0]!.dosya)).toBe(true); expect(ad(d)).toBe('önce');
  const son = d.noktalar().at(-1)!; expect(son.ad).toBe('Eski hâline dönmeden önce'); expect(d.noktayaDon(son.dosya)).toBe(true); expect(ad(d)).toBe('sonra'); d.kapat();
});

test('eski sürümden kalan proje açılınca son hâli noktaya döner', () => {
  const k = yer(); let d = kur(k); yap(d, 'eski'); d.kapat(); fs.rmSync(path.join(k, 'nesil', 'otomatik.jsonl'));
  d = Depo.ac(k); expect(oto(d)).toEqual(['Son açılıştan kalan']); yap(d, 'yeni'); expect(d.noktayaDon(d.noktalar()[0]!.dosya)).toBe(true); expect(ad(d)).toBe('eski'); d.kapat();
});

test('bir ay çalışınca dosya sayısı sınırlı kalır, her günün son hâli ve elle konan nokta durur', () => {
  const k = yer(); let d = kur(k), elle = '';
  for (let g = 0; g < 28; g++) {
    for (let i = 0; i < 12; i++) { vi.setSystemTime(BAS + g * GUN + i * 11 * DK); yap(d, `${g}-${i}`); if (g === 2 && i === 5) { d.nokta('Teslim'); elle = d.noktalar().find(n => !n.oto)!.dosya; } }
    d.kapat(); d = Depo.ac(k);
  }
  const l = d.noktalar(), dosyalar = fs.readdirSync(path.join(k, 'nesil')).filter(a => a.endsWith('.json'));
  expect(dosyalar.length).toBeLessThan(75); expect(l.every(n => dosyalar.includes(`${n.dosya}.json`))).toBe(true); expect(l.some(n => n.dosya === elle)).toBe(true);
  const gunler = gunlereBol(l.filter(n => n.oto), new Date(BAS + 27 * GUN + 3 * SAAT)); expect(gunler).toHaveLength(28); expect(gunler.at(-1)!.gun).toBe('Bugün'); expect(gunler.at(-2)!.gun).toBe('Dün');
  expect(d.noktayaDon(gunler[4]!.noktalar.at(-1)!.dosya)).toBe(true); expect(ad(d)).toBe('4-11'); d.kapat();
});

test('bozuk ya da silinmiş liste projeyi ve elle konanları etkilemez', () => {
  const k = yer(); let d = kur(k); d.nokta('Elle'); yap(d, 'a'); d.otoNokta('Deneme'); d.kapat();
  const y = path.join(k, 'nesil', 'otomatik.jsonl'); fs.writeFileSync(y, 'çöp\n' + fs.readFileSync(y, 'utf8').slice(0, -9));
  d = Depo.ac(k); expect(ad(d)).toBe('a'); expect(d.noktalar().some(n => n.ad === 'Elle' && !n.oto)).toBe(true); d.kapat();
  for (const a of fs.readdirSync(path.join(k, 'nesil')).filter(x => x.endsWith('.json')).slice(0, 1)) fs.rmSync(path.join(k, 'nesil', a));
  d = Depo.ac(k); expect(d.noktalar().filter(n => n.oto).every(n => fs.existsSync(path.join(k, 'nesil', `${n.dosya}.json`)))).toBe(true); d.kapat();
});

test('yalnız bakmak için açılan projeye nokta yazılmaz', () => {
  const k = yer(), d = kur(k); d.kapat(); const once = fs.readdirSync(path.join(k, 'nesil')); const s = Depo.ac(k, { salt: true }); expect(s.otoNokta('x')).toBe(false); s.kapat(); expect(fs.readdirSync(path.join(k, 'nesil'))).toEqual(once);
});
