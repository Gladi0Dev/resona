import path from 'node:path';
import { afterAll, expect, test } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { Depo, diskBasvurulari } from '../../src/cekirdek/depo.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { donusHazirla, donusIslemi, gidisIslemi, gidisManifesti, paketOku } from '../../src/cekirdek/paket.ts';
import type { DonusManifesti, GidisManifesti } from '../../src/ortak/paket.ts';
import type { Alim, Kimlik, Klip, Medya, Proje, Replik } from '../../src/ortak/proje.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import { gecici, ozet, sesMedyasi, temizle, yeni } from './uretec.ts';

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
