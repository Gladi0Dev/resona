import fs from 'node:fs';
import path from 'node:path';
import { afterAll, expect, test, vi } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { Depo, diskBasvurulari } from '../../src/cekirdek/depo.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { sonGidisIslemi } from '../../src/cekirdek/oda.ts';
import { donusHazirla, donusIslemi, geriGelenSahipsizler, gidisIslemi, gidisManifesti, paketOku } from '../../src/cekirdek/paket.ts';
import type { DonusManifesti, GidisManifesti } from '../../src/ortak/paket.ts';
import type { Alim, Kimlik, Klip, Medya, Proje, Replik } from '../../src/ortak/proje.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import { gecici, ozet, rast, sec, sesMedyasi, tam, temizle, yeni } from './uretec.ts';

const kok = gecici('yuzen'), yer = (ad: string): string => path.join(kok, ad);
afterAll(() => temizle(kok));
const duz = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
let saat = Date.UTC(2026, 9, 1);
const simdi = (): string => new Date(saat += 1000).toISOString();
const yap = (p: Proje, i: Islem | null): Proje => { expect(i).not.toBeNull(); return I.uygula(p, i!, 'ileri'); };
const replikli = (p: Proje, n: number): Islem[] => { const l: Islem[] = []; for (let i = 0; i < n; i++) { const x = I.replikEkle(p, { giris: 48_000 + i * 96_000, cikis: 108_000 + i * 96_000, metin: `söz ${i + 1}` })!; p = yap(p, x); l.push(x); } return l; };
const gidis = (p: Proje): GidisManifesti => paketOku(duz(gidisManifesti(p, { kisi: 'Bölüm', karakterler: [], video: false }, yeni(), simdi(), null))) as GidisManifesti;
const oyuncu = (y: Proje): Proje => { const b = bosProje(y.ad, y.oran); return yap(b, gidisIslemi(b, gidis(y)).islem); };
function kayit(p: Proje, r: Kimlik | null, kay = 0): Islem {
  const m: Medya = { ...sesMedyasi(40_000), kayit: { zaman: simdi(), olculenOran: null, bosluklar: [], yarim: false } }, t = { ...m, sha256: ozet(m.id) }, b = I.belgeKur(t);
  return I.alimYerlestir(p, { medya: t, belge: b, alim: I.alimKur(t, b), replik: r, konum: (p.replikler.find(x => x.id === r)?.giris ?? 900_000) + kay })!;
}
function donus(o: Proje, y: Proje, alim: Kimlik): Islem {
  const m = donusHazirla(o, { kisi: 'Ayşe', hepsi: false }, yeni(), simdi()).manifest, a = m.alimlar.filter(x => x.id === alim), g = paketOku(duz({ ...m, alimlar: a, replikler: m.replikler.filter(r => r.id === a[0]!.replik) })) as DonusManifesti;
  return donusIslemi(y, g, new Map(a.map(x => [x.id, { ...sesMedyasi(x.dosyaBas + x.dosyaBoy), sha256: x.dosya.sha256, kayit: { zaman: x.zaman ?? '', olculenOran: null, bosluklar: [], yarim: false } }]))).islem!;
}
const klipleri = (p: Proje, r: Kimlik): Klip[] => I.replikKlipleri(p, r), replik = (p: Proje, r: Kimlik): Replik => p.replikler.find(x => x.id === r)!;
const tekrar = (p: Proje, r: Kimlik): Alim => p.alimlar.findLast(a => a.replik === r)!;

test('yönetmen: başka repliğe gelen kayıtlar geri almada yerinde kalır, aynı repliğe gelen düşer, yineleyince döner', () => {
  const k = yer('yonetmen'); let d = Depo.olustur(k, 'Bölüm', 48000);
  for (const i of replikli(d.proje, 3)) d.uygula(i);
  let o = oyuncu(d.proje);
  const [a, b, c] = o.replikler.map(r => r.id) as [Kimlik, Kimlik, Kimlik], gelsin = (r: Kimlik): void => { o = yap(o, kayit(o, r)); d.uygula(donus(o, d.proje, o.alimlar.at(-1)!.id), true); };
  gelsin(a);
  const ilk = klipleri(d.proje, a);
  d.uygula(I.klipSil(d.proje, [ilk[0]!.id])!); d.uygula(I.replikDegistir(d.proje, c, { metin: 'başka' })!);
  gelsin(b); gelsin(a);
  const once = d.proje, ikinci = klipleri(once, a), bKlip = klipleri(once, b);
  expect(ikinci).toHaveLength(1); expect(d.geriAd).toBe('Repliği değiştir');
  expect(d.geriAl()).toBe(true); expect(d.dusen).toBe(0); expect(replik(d.proje, c).metin).toBe('söz 3'); expect(klipleri(d.proje, a)).toEqual(ikinci); expect(klipleri(d.proje, b)).toEqual(bKlip);
  expect(d.geriAd).toBe('Klibi sil'); expect(d.geriAl()).toBe(true); expect(d.dusen).toBe(1);
  expect(klipleri(d.proje, a)).toEqual(ilk); expect(klipleri(d.proje, b)).toEqual(bKlip); expect(d.proje.alimlar).toHaveLength(3); expect(I.alimSec(d.proje, a, tekrar(d.proje, a).id)).not.toBeNull();
  d.kapat(); d = Depo.ac(k); expect(d.rapor.uyarilar).toEqual([]);
  expect(d.yinele()).toBe(true); expect(d.dusen).toBe(0); expect(klipleri(d.proje, a)).toEqual(ikinci); expect(d.yinele()).toBe(true); expect(duz(d.proje)).toEqual(duz(once)); expect(d.yinele()).toBe(false);
  while (d.geriAl()) expect(d.proje.alimlar).toHaveLength(3);
  expect(d.geriAd).toBeNull(); expect(d.proje.replikler).toHaveLength(0); d.kapat();
});
test('yönetmen: izi ya da karakteri kuran iş geri alınınca oyuncuların o izdeki kayıtları çizelgede kalır', () => {
  const k = yer('iz'); let d = Depo.olustur(k, 'Bölüm', 48000);
  for (const i of replikli(d.proje, 4)) d.uygula(i);
  const [a, b, c, e] = d.proje.replikler.map(r => r.id) as [Kimlik, Kimlik, Kimlik, Kimlik];
  d.uygula(kayit(d.proje, a)); d.uygula(I.replikKisi(d.proje, e, 'Ayşe')!); const iz = d.proje.klipler[0]!.iz;
  let o = oyuncu(d.proje); for (const r of [b, c, e]) { o = yap(o, kayit(o, r)); d.uygula(donus(o, d.proje, o.alimlar.at(-1)!.id), true); }
  const once = d.proje; expect(klipleri(once, b)[0]!.iz).toBe(iz);
  expect(d.geriAl()).toBe(true); expect(d.dusen).toBe(0); expect(d.proje.izler.find(z => z.id === klipleri(d.proje, e)[0]!.iz)).toMatchObject({ ad: 'Ayşe', karakter: null });
  expect(d.geriAl()).toBe(true); expect(d.dusen).toBe(0); expect(d.proje.klipler).toHaveLength(3); expect(klipleri(d.proje, a)).toEqual([]); expect(klipleri(d.proje, b)).toEqual(klipleri(once, b)); expect(d.proje.izler.some(z => z.id === iz)).toBe(true);
  const son = d.proje; d.kapat(); d = Depo.ac(k); expect(d.proje).toEqual(duz(son)); expect(d.yinele() && d.yinele()).toBe(true); expect(duz(d.proje)).toEqual(duz(once)); d.kapat();
});
test('taşınan klibin yerine yeni kayıt gelmişken taşıma geri alınınca eski tekrar taşınmamış yerine döner', () => {
  const d = Depo.olustur(yer('tasinan'), 'Bölüm', 48000); for (const i of replikli(d.proje, 1)) d.uygula(i);
  let o = oyuncu(d.proje); const r = d.proje.replikler[0]!.id, gelsin = (): void => { o = yap(o, kayit(o, r)); d.uygula(donus(o, d.proje, o.alimlar.at(-1)!.id), true); };
  gelsin(); const ilk = klipleri(d.proje, r)[0]!, a = tekrar(d.proje, r).id;
  d.uygula(I.klipTasi(d.proje, [ilk.id], 5000)!); gelsin(); expect(klipleri(d.proje, r)[0]!.id).not.toBe(ilk.id);
  expect(d.geriAl()).toBe(true); expect(d.dusen).toBe(0); d.uygula(I.alimSec(d.proje, r, a)!); expect(klipleri(d.proje, r).map(k => k.bas)).toEqual([ilk.bas]); d.kapat();
});
test('oyuncu: kaydını geri alınca yönetmenin sonradan gelen değişikliği durur, replik kaydedilmemiş olur', () => {
  let y = bosProje('Bölüm', 48000); for (const i of replikli(y, 3)) y = yap(y, i);
  const k = yer('oyuncu'); let d = Depo.olustur(k, 'Bölüm', 48000); d.uygula(gidisIslemi(d.proje, gidis(y)).islem!);
  const r = d.proje.replikler[1]!.id;
  d.uygula(kayit(d.proje, r));
  y = yap(y, I.replikDegistir(y, r, { giris: 240_000, cikis: 300_000 })); d.uygula(gidisIslemi(d.proje, gidis(y)).islem!, true);
  expect(replik(d.proje, r)).toMatchObject({ giris: 240_000, durum: 'kaydedildi' }); expect(d.geriAd).toBe('Replik 2 kaydı');
  const once = d.proje; expect(d.geriAl()).toBe(true); expect(d.dusen).toBe(0);
  expect(replik(d.proje, r)).toMatchObject({ giris: 240_000, cikis: 300_000, durum: 'bos', comp: [] }); expect(d.proje.klipler).toEqual([]); expect(d.proje.alimlar).toHaveLength(1);
  expect(d.geriAd).toBeNull(); expect(d.geriAl()).toBe(false); d.kapat(); d = Depo.ac(k);
  expect(d.yinele()).toBe(true); expect(duz(d.proje)).toEqual(duz(once)); d.kapat();
});
test('oyuncu: kendi eklediği replik geri alınınca araya gelen replik zaman sırasında kalır', () => {
  let y = bosProje('Bölüm', 48000); for (const i of replikli(y, 4)) y = yap(y, i);
  const d = Depo.olustur(yer('sira'), 'Bölüm', 48000); d.uygula(gidisIslemi(d.proje, gidis(y)).islem!);
  d.uygula(I.replikEkle(d.proje, { giris: 0, cikis: 9000, metin: 'kendi' })!); y = yap(y, I.replikEkle(y, { giris: 200_000, cikis: 230_000, metin: 'araya' })); d.uygula(gidisIslemi(d.proje, gidis(y)).islem!, true);
  expect(d.geriAl()).toBe(true); expect(d.dusen).toBe(0); expect(d.proje.replikler.map(r => r.id)).toEqual(y.replikler.map(r => r.id)); d.kapat();
});
test('oyuncu: sahipsiz kaydı bağlamak geri alınınca, araya giren replik kayması sahipsiz kaydın yerini değiştirmez', () => {
  let y = bosProje('Bölüm', 48000); for (const i of replikli(y, 2)) y = yap(y, i);
  const d = Depo.olustur(yer('sahipsiz'), 'Bölüm', 48000); d.uygula(gidisIslemi(d.proje, gidis(y)).islem!);
  const r = d.proje.replikler[0]!.id;
  d.uygula(I.replikEkle(d.proje, { giris: 700_000, cikis: 760_000, metin: 'kendi' })!); const kendi = d.proje.replikler.at(-1)!.id;
  d.uygula(kayit(d.proje, kendi)); d.uygula(I.replikSil(d.proje, [kendi])!);
  const a = d.proje.alimlar[0]!, konum = I.alimKonumu(d.proje, a);
  d.uygula(I.alimBagla(d.proje, a.id, r)!); y = yap(y, I.replikDegistir(y, r, { giris: 60_000, cikis: 118_000 })); d.uygula(gidisIslemi(d.proje, gidis(y)).islem!, true);
  expect(d.geriAl()).toBe(true); expect(d.dusen).toBe(0); expect(d.proje.alimlar[0]!.replik).toBeNull(); expect(I.alimKonumu(d.proje, d.proje.alimlar[0]!)).toBe(konum); expect(replik(d.proje, r).giris).toBe(60_000); d.kapat();
});
test('sınırlar: 500 kullanıcı adımı gelenlerden ayrı sayılır; 2000 gelen dolunca en eski gelenin altı geri alınmaz', () => {
  const k = yer('sinir'); let d = Depo.olustur(k, 'x', 48000);
  const ad = (n: number): Islem => I.izDegistir(d.proje, d.proje.izler[0]!.id, { ad: `a${n}` }, `ad ${n}`)!, isaret = (n: number): Islem => I.isaretEkle(d.proje, n * 10_000)!;
  for (let i = 0; i < 510; i++) { d.uygula(ad(i)); if (i % 5 === 0) d.uygula(isaret(i), true); }
  let g = 0; while (d.geriAl()) g++;
  expect(g).toBe(500); expect(d.proje.isaretler).toHaveLength(102); expect(d.proje.izler[0]!.ad).toBe('a9'); expect(d.yinele()).toBe(true);
  d.kapat(); d = Depo.ac(k); expect(d.geriAd).toBe('ad 10'); expect(d.yineleAd).toBe('ad 11');
  d.uygula(ad(1000)); for (let i = 0; i < 1999; i++) d.uygula(isaret(1000 + i), true);
  expect(d.geriAd).toBe('ad 1000'); d.uygula(isaret(5000), true); d.uygula(isaret(5001), true); expect(d.geriAd).toBeNull(); expect(d.geriAl()).toBe(false);
  d.uygula(ad(2000)); expect(d.geriAl()).toBe(true); expect(d.proje.izler[0]!.ad).toBe('a1000'); expect(d.proje.isaretler).toHaveLength(2103);
  const son = d.proje; d.kapat(); d = Depo.ac(k); expect(d.proje).toEqual(duz(son)); expect([d.geriAd, d.yineleAd]).toEqual([null, 'ad 2000']); d.kapat();
});
test('günlükteki gelen kayıtların sesi başvuru sayılır', async () => {
  const k = yer('basvuru'), d = Depo.olustur(k, 'x', 48000); for (const i of replikli(d.proje, 1)) d.uygula(i);
  let o = oyuncu(d.proje); const r = o.replikler[0]!.id; o = yap(o, kayit(o, r)); d.uygula(I.izEkle(d.proje, 'z')!); d.uygula(donus(o, d.proje, o.alimlar[0]!.id), true); d.geriAl();
  const m = d.proje.medya[0]!.id, v = (await diskBasvurulari(k, async () => {}))!; expect(v.medya.has(m)).toBe(true); expect(v.kokler.has(d.proje.alimlar[0]!.belge)).toBe(true); d.kapat();
});
test('2000 yüzen gelen adımın altındaki iş beklemeden geri alınır', () => {
  const k = yer('hiz'); let d = Depo.olustur(k, 'Bölüm', 48000);
  const N = 2000, l: Replik[] = Array.from({ length: N }, (_, i) => ({ ...I.bosReplik(i + 1, d.proje.replikler[0]?.karakter ?? '', 48_000 + i * 96_000, 108_000 + i * 96_000, `söz ${i + 1}`) }));
  d.uygula(I.replikEkle(d.proje, { giris: 0, cikis: 40_000, metin: 'ilk' })!); const kr = d.proje.replikler[0]!.karakter;
  d.uygula(I.islemOlustur(d.proje, 'çok replik', l.map(r => I.ekle('replikler', { ...r, karakter: kr })))!);
  d.uygula(kayit(d.proje, d.proje.replikler[0]!.id)); d.uygula(I.klipSil(d.proje, [d.proje.klipler[0]!.id])!);
  const o = oyuncu(d.proje);
  for (const r of l) { const m = yap({ ...o, replikler: o.replikler.filter(x => x.id === r.id), medya: [], alimlar: [], klipler: [], belgeler: [] }, kayit(o, r.id)); d.uygula(donus(m, d.proje, m.alimlar[0]!.id), true); }
  expect(d.proje.klipler).toHaveLength(N); expect(d.geriAd).toBe('Klibi sil');
  const sure = (f: () => void): number => { const t = performance.now(); f(); return Math.round(performance.now() - t); }, once = d.proje;
  const olcum = { geriAl: sure(() => { expect(d.geriAl()).toBe(true); }), yinele: sure(() => { expect(d.yinele()).toBe(true); }), geriAl2: sure(() => { expect(d.geriAl()).toBe(true); }), geriAl3: sure(() => { expect(d.geriAl()).toBe(true); }) };
  expect(d.proje.klipler).toHaveLength(N); expect(d.dusen).toBe(0); d.yinele(); d.yinele(); expect(duz(d.proje)).toEqual(duz(once));
  d.kapat(); d = Depo.ac(k); expect(d.geriAd).toBe('Klibi sil'); d.kapat();
  expect(Math.max(olcum.geriAl, olcum.yinele, olcum.geriAl2, olcum.geriAl3)).toBeLessThan(1500);
});
test('600 yüzen kaydın altında geri alıp yinelemek günlüğü büyütmez, açılınca geçmiş durur', () => {
  const k = yer('gunluk'), N = 600, bosalt = vi.spyOn(fs, 'fsyncSync').mockImplementation(() => {}); let d = Depo.olustur(k, 'Bölüm', 48000);
  d.uygula(I.replikEkle(d.proje, { giris: 0, cikis: 40_000, metin: 'ilk' })!); const kr = d.proje.replikler[0]!.karakter, l = Array.from({ length: N }, (_, i) => ({ ...I.bosReplik(i + 2, kr, 48_000 + i * 96_000, 108_000 + i * 96_000, `söz ${i + 2}`) }));
  d.uygula(I.islemOlustur(d.proje, 'çok replik', l.map(r => I.ekle('replikler', r)))!); d.uygula(kayit(d.proje, d.proje.replikler[0]!.id));
  const o = oyuncu(d.proje), boy = (): number => fs.readdirSync(path.join(k, 'islem')).reduce((n, a) => n + fs.statSync(path.join(k, 'islem', a)).size, 0);
  for (const r of l) { const m = yap({ ...o, replikler: o.replikler.filter(x => x.id === r.id) }, kayit(o, r.id)); d.uygula(donus(m, d.proje, m.alimlar[0]!.id), true); }
  const once = boy(); for (let i = 0; i < 20; i++) { expect(d.geriAl()).toBe(true); expect(d.yinele()).toBe(true); }
  expect(boy() - once).toBeLessThan(1e6); const { geriAd } = d, son = d.proje; expect(geriAd).not.toBeNull();
  d.kapat(); d = Depo.ac(k); expect(d.geriAd).toBe(geriAd); expect(d.proje).toEqual(duz(son)); expect(d.geriAl()).toBe(true); expect(d.dusen).toBe(0); expect(d.proje.klipler).toHaveLength(N); d.kapat(); bosalt.mockRestore();
});
test('silinen repliğe gelen kayıt asıl repliğini saklar; silme geri alınınca sayılır, bağlanınca yerine oturur', () => {
  const d = Depo.olustur(yer('geriGelen'), 'Bölüm', 48000); for (const i of replikli(d.proje, 3)) d.uygula(i);
  let o = oyuncu(d.proje); const [r, q] = d.proje.replikler.map(x => x.id) as [Kimlik, Kimlik]; o = yap(yap(o, kayit(o, r)), kayit(yap(o, kayit(o, r)), q)); const [a, b] = o.alimlar.map(x => x.id) as [Kimlik, Kimlik];
  d.uygula(I.replikSil(d.proje, [r])!); d.uygula(donus(o, d.proje, a), true); d.uygula(donus(o, d.proje, b), true);
  expect(d.proje.alimlar.find(x => x.id === a)!.replik).toBeNull(); const once = d.proje;
  expect(d.geriAl()).toBe(true); expect(d.dusen).toBe(0); expect(geriGelenSahipsizler(once, d.proje)).toEqual([a]);
  expect(geriGelenSahipsizler(d.proje, d.proje)).toEqual([]); expect(geriGelenSahipsizler(d.proje, once)).toEqual([]);
  d.uygula(I.alimBagla(d.proje, a, r)!); expect(klipleri(d.proje, r).map(k => k.bas)).toEqual(klipleri(o, r).map(k => k.bas)); expect(geriGelenSahipsizler(once, d.proje)).toEqual([]); d.kapat();
});
const uyuyor = (p: Proje, m: GidisManifesti): void => { for (const q of m.replikler) expect(replik(p, q.id)).toMatchObject({ metin: q.metin, giris: q.giris, cikis: q.cikis, karakter: q.karakter }); for (const k of m.karakterler) expect(p.karakterler.find(x => x.id === k.id)).toMatchObject({ ad: k.ad }); };
const hepsi = (m: GidisManifesti): Kimlik[] => m.karakterler.map(k => k.id);
test('oyuncu: geri alma ya da yineleme güncellemeyi düşürünce son gidiş yeniden uygulanır, yineleme korunur', () => {
  const kur = (ad: string): { d: Depo; y: Proje } => { let y = bosProje('Bölüm', 48000); for (const i of replikli(y, 4)) y = yap(y, i); y = yap(y, I.replikKisi(y, y.replikler[3]!.id, 'Mehmet')); const d = Depo.olustur(yer(ad), 'Bölüm', 48000); d.uygula(gidisIslemi(d.proje, gidis(y)).islem!); return { d, y }; };
  const metinler = (y: Proje): Proje => y.replikler.reduce((p, r) => yap(p, I.replikDegistir(p, r.id, { metin: `${r.metin} YENI` })), y);
  const onar = (d: Depo, m: GidisManifesti): void => {
    expect(d.dusen).toBe(1); expect(d.proje.replikler.some(r => !r.metin.endsWith('YENI'))).toBe(true); const ileri = d.yineleAd, { geriAd } = d;
    expect(sonGidisIslemi(d.proje, m, [])).toBeNull(); expect(sonGidisIslemi(d.proje, { ...m, proje: { ...m.proje, id: yeni() } }, hepsi(m))).toBeNull();
    const i = sonGidisIslemi(d.proje, m, hepsi(m)); expect(i).not.toBeNull(); d.uygula(i!, true); uyuyor(d.proje, m); expect([d.yineleAd, d.geriAd]).toEqual([ileri, geriAd]); expect(sonGidisIslemi(d.proje, m, hepsi(m))).toBeNull();
    const son = d.proje; d.kapat(); const e = Depo.ac(d.klasor); expect(e.proje).toEqual(duz(son)); e.kapat();
  };
  { const { d, y: ilk } = kur('ad'); d.uygula(kayit(d.proje, ilk.replikler[0]!.id)); const y = metinler(ilk), kr = y.replikler[0]!.karakter, m = gidis({ ...y, karakterler: y.karakterler.map(k => k.id === kr ? { ...k, ad: 'Ayşegül' } : k) }); d.uygula(gidisIslemi(d.proje, m).islem!, true); uyuyor(d.proje, m); expect(d.geriAl()).toBe(true); onar(d, m); }
  { const { d, y: ilk } = kur('silme'); d.uygula(I.replikSil(d.proje, [ilk.replikler[1]!.id])!); const m = gidis(metinler(ilk)); d.uygula(gidisIslemi(d.proje, m).islem!, true); expect(d.geriAl()).toBe(true); onar(d, m); }
  { const { d, y: ilk } = kur('birlesen'); const r = ilk.replikler[3]!.id; d.uygula(kayit(d.proje, r)); d.geriAl(); let y = metinler(ilk); y = yap(y, I.replikKisi(y, r, y.karakterler.find(k => k.id === y.replikler[0]!.karakter)!.ad)); y = { ...y, karakterler: y.karakterler.filter(k => k.ad !== 'Mehmet') }; const m = gidis(y); d.uygula(gidisIslemi(d.proje, m).islem!, true); expect(d.yinele()).toBe(true); onar(d, m); }
});
test('elle açılan daha yeni paketin üstüne eski gidiş yeniden uygulanmaz', () => {
  let y = bosProje('Bölüm', 48000); for (const i of replikli(y, 2)) y = yap(y, i);
  const eski = gidis(y), o = oyuncu(y); expect(sonGidisIslemi(o, { ...eski, replikler: eski.replikler.map(r => ({ ...r, metin: 'eski' })) }, hepsi(eski))).toBeNull();
});
test('oyuncu: rastgele sıralarda düşen her güncelleme son gidişle tam onarılır', () => {
  const bosalt = vi.spyOn(fs, 'fsyncSync').mockImplementation(() => {}); let dusen = 0;
  for (let t = 0; t < 300; t++) {
    const r = rast(t), k = yer(`r${t}`), d = Depo.olustur(k, 'Bölüm', 48000); let y = bosProje('Bölüm', 48000); for (const i of replikli(y, 6)) y = yap(y, i);
    for (const q of y.replikler) y = I.uygula(y, I.replikKisi(y, q.id, sec(r, ['Ayşe', 'Mehmet', 'Zeynep'])) ?? { ad: '', geri: [], ileri: [] }, 'ileri');
    let m = gidis(y); d.uygula(gidisIslemi(d.proje, m).islem!);
    for (let i = 0; i < 25; i++) {
      const z = r(), q = sec(r, y.replikler), kendi = d.proje.replikler.length ? sec(r, d.proje.replikler) : null;
      if (z < 0.25 && kendi) d.uygula(kayit(d.proje, kendi.id));
      else if (z < 0.33 && kendi && d.proje.replikler.length > 2) d.uygula(I.replikSil(d.proje, [kendi.id])!);
      else if (z < 0.6) {
        const l = [I.replikDegistir(y, q.id, { metin: `m${i}` }), r() < 0.5 ? I.replikDegistir(y, sec(r, y.replikler).id, { cikis: q.cikis + 400_000 + tam(r, 0, 9000) }) : null]; for (const x of l) if (x) y = I.uygula(y, x, 'ileri');
        const p = I.replikKisi(y, sec(r, y.replikler).id, sec(r, ['Ayşe', 'Mehmet', 'Zeynep'])); if (p) y = yap(y, p); const x = sec(r, y.karakterler); if (r() < 0.3) y = { ...y, karakterler: y.karakterler.map(e => e === x ? { ...e, ad: `${x.ad.slice(0, 6)}${i}` } : e) };
        m = gidis(y); const { islem } = gidisIslemi(d.proje, m); if (islem) d.uygula(islem, true);
      } else if ((z < 0.85 ? d.geriAl() : d.yinele()) && d.dusen) { dusen++; const x = sonGidisIslemi(d.proje, m, hepsi(m)); if (x) d.uygula(x, true); try { uyuyor(d.proje, m); } catch (h) { throw new Error(`tohum ${t}, adım ${i}`, { cause: h }); } }
    }
    const son = d.proje; d.kapat(); const e = Depo.ac(k); expect(e.proje).toEqual(duz(son)); e.kapat(); temizle(k);
  }
  bosalt.mockRestore(); expect(dusen).toBeGreaterThan(30);
});
