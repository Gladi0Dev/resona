import { expect, test } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { dahaYenisiAcilmis, donusHazirla, donusIslemi, donusPlani, donusSayilari, gidisIslemi, gidisManifesti, METIN_DEGISTI, paketBagi, paketDosyaAdi, PaketHatasi, paketOku, type DonusSonucu } from '../../src/cekirdek/paket.ts';
import { islemOku, projeOku, projeYaz } from '../../src/cekirdek/sema.ts';
import type { DonusManifesti, GidisManifesti, Hamli } from '../../src/ortak/paket.ts';
import { BEKLER, PAKET_BAGI, YENIDEN_ISTEGI } from '../../src/ortak/paket.ts';
import type { Kimlik, Medya, Proje, Replik } from '../../src/ortak/proje.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import { ozet, rast, sec, sesMedyasi, tam, yeni } from './uretec.ts';

const yap = (p: Proje, i: Islem | null): Proje => { expect(i).not.toBeNull(); return I.uygula(p, islemOku(JSON.parse(JSON.stringify(i))), 'ileri'); };
const gecir = <T>(m: T): T => paketOku(JSON.parse(JSON.stringify(m))) as T;
let saat = Date.UTC(2026, 9, 1);
const simdi = (): string => new Date(saat += 1000).toISOString();
const KISILER = ['Ayşe', 'Mehmet', 'Zeynep'];
function yonetmen(n = 45, tohum = 1): Proje {
  const r = rast(tohum);
  let p = bosProje('Bölüm 1', 48000);
  for (let i = 0; i < n; i++) p = yap(p, I.replikEkle(p, { giris: 48_000 + i * 96_000 + tam(r, 0, 9000), cikis: 48_000 + i * 96_000 + 60_000 + tam(r, 0, 9000), metin: `söz ${i + 1}` }));
  for (const [i, q] of p.replikler.entries()) p = yap(p, I.replikKisi(p, q.id, KISILER[i % 3]!));
  return p;
}
const kisi = (p: Proje, ad: string): Kimlik => p.karakterler.find(k => k.ad === ad)!.id;
const gidis = (p: Proje, ad: string, zaman = simdi()): GidisManifesti => gecir(gidisManifesti(p, { kisi: ad, karakterler: [kisi(p, ad)], video: false }, yeni(), zaman, null));
const ac = (m: GidisManifesti, o: Proje = bosProje(m.proje.ad, m.proje.oran)): Proje => yap(o, gidisIslemi(o, m).islem);
const ses = (n: number): Medya => { const m = sesMedyasi(n); return { ...m, sha256: ozet(m.id), kayit: { zaman: simdi(), olculenOran: null, bosluklar: [], yarim: false } }; };
function kaydet(p: Proje, replik: Kimlik | null, kay = 0, gecikme = 0, boy = 70_000): Proje {
  const m = ses(boy), b = I.belgeKur(m), r = p.replikler.find(x => x.id === replik);
  return yap(p, I.alimYerlestir(p, { medya: m, belge: b, alim: I.alimKur(m, b, { gecikme }), replik, konum: (r?.giris ?? 10_000) + kay }));
}
const metinliler = (p: Proje, k: string): Replik[] => p.replikler.filter(r => r.karakter === kisi(p, k) && r.metin);
const donus = (p: Proje, ad: string, hepsi = false): DonusManifesti => gecir(donusHazirla(p, { kisi: ad, hepsi }, yeni(), simdi()).manifest);
const sesler = (m: DonusManifesti, haric: ReadonlySet<Kimlik> = new Set()): Map<Kimlik, Medya> => new Map(m.alimlar.filter(a => !haric.has(a.id)).map(a => [a.id, { ...sesMedyasi(a.dosyaBas + a.dosyaBoy), sha256: a.dosya.sha256, kayit: { zaman: a.zaman ?? '', olculenOran: null, bosluklar: [], yarim: false } }]));
const birlestir = (p: Proje, m: DonusManifesti): { p: Proje; s: DonusSonucu } => { const s = donusIslemi(p, m, sesler(m)); return { s, p: s.islem ? yap(p, s.islem) : p }; };
const saglam = (p: Proje): void => { const { bayt } = projeYaz({ bicim: 'resona-proje', surum: [1, 0], gerekenler: [], nesil: 1, oncekiOzet: null, yazan: 'x', yazildi: 'x', proje: p }, []), o = projeOku(bayt); expect(o.uyarilar).toEqual([]); expect(o.dosya.proje).toEqual(JSON.parse(JSON.stringify(p))); };
const shaBul = (p: Proje): Map<Kimlik, string | null> => new Map(p.belgeler.map(b => [b.id, p.medya.find(m => m.id === b.kanallar[0]![0]!.medya)!.sha256]));
const yerler = (p: Proje, replik?: Kimlik): unknown[] => { const s = shaBul(p); return p.klipler.filter(k => !replik || I.replikKlipleri(p, replik).includes(k)).map(k => [s.get(k.kaynak.tur === 'belge' ? k.kaynak.belge : ''), k.bas, k.uzunluk, k.icerikBas, k.girisFade, k.cikisFade]).sort((a, b) => Number(a[1]) - Number(b[1]) || Number(a[3]) - Number(b[3])); };
const icerik = (p: Proje): unknown => {
  const s = shaBul(p), kr = new Map(p.karakterler.map(k => [k.id, k.ad]));
  return { karakterler: p.karakterler.map(k => [k.ad, k.renk]), izler: p.izler.map(z => [z.ad, z.renk, z.rol, kr.get(z.karakter ?? '')]), replikler: p.replikler.map(r => [r.id, r.no, r.giris, r.cikis, r.metin, r.durum, kr.get(r.karakter), r.comp]),
    klipler: p.klipler.map(k => JSON.stringify([p.izler.find(z => z.id === k.iz)!.ad, k.ad, s.get(k.kaynak.tur === 'belge' ? k.kaynak.belge : ''), k.bas, k.uzunluk, k.icerikBas, k.kat])).sort(), alimlar: p.alimlar.map(a => JSON.stringify([a.id, a.replik, a.ankraj, a.etiket, a.replikSurum, a.oyuncu])).sort() };
};

test('45 replik gidip kaydedilip dönünce tek örnek kaymaz, tek adımda geri alınır, ikinci açış bir şey yapmaz', () => {
  let y = yonetmen();
  const ilk = y;
  for (const [n, ad] of KISILER.entries()) {
    const g = gidis(y, ad);
    expect(g.replikler.length).toBe(45);
    let o = ac(g);
    expect(o.id).not.toBe(y.id);
    expect(paketBagi(o)).toMatchObject({ proje: ilk.id, kisi: ad });
    expect(o.replikler.filter(r => r.durum === 'gereksiz').length).toBe(30);
    const r = rast(n + 5);
    for (const q of metinliler(o, ad)) o = kaydet(o, q.id, tam(r, -5000, 5000), tam(r, 0, 900));
    saglam(o);
    const m = donus(o, ad), once = y, sayi = donusSayilari(y, m);
    expect(sayi).toEqual({ kayit: 15, ayni: 0, kullanilacak: 15, tekrara: 0, eskiMetin: 0, sahipsiz: 0, yeniReplik: 0 });
    const s = birlestir(y, m);
    y = s.p;
    expect(s.s.kullanilan).toBe(15);
    for (const q of metinliler(o, ad)) expect(yerler(y, q.id)).toEqual(yerler(o, q.id));
    for (const a of m.alimlar) expect(I.alimKonumu(y, y.alimlar.find(x => x.id === a.id)!)).toBe(I.alimKonumu(o, o.alimlar.find(x => x.id === a.id)!));
    const geri = I.uygula(y, s.s.islem!, 'geri');
    expect({ ...geri, medya: [], belgeler: [], alimlar: [] }).toEqual({ ...once, medya: [], belgeler: [], alimlar: [] });
    expect(geri.alimlar.length).toBe(once.alimlar.length + 15);
    saglam(geri);
    for (const a of m.alimlar) { const k = yap(geri, I.alimSec(geri, a.replik, a.id)); expect(yerler(k, a.replik)).toEqual(yerler(o, a.replik)); }
    expect(I.uygula(geri, s.s.islem!, 'ileri')).toEqual(y);
    const iki = birlestir(y, m);
    expect(iki.s).toMatchObject({ islem: null, ayni: 15, kullanilan: 0, tekrar: 0 });
  }
  saglam(y);
  expect(y.klipler.length).toBe(45);
  expect(y.replikler.every(r => r.durum === 'kaydedildi')).toBe(true);
  expect(y.izler.filter(z => z.karakter).map(z => z.ad)).toEqual(y.karakterler.filter(k => KISILER.includes(k.ad)).map(k => k.ad));
});
test('üç oyuncunun paketi altı sırada da aynı sonucu verir', () => {
  const y = yonetmen(12), paketler = KISILER.map((ad, n) => {
    let o = ac(gidis(y, ad));
    for (const q of metinliler(o, ad)) { o = kaydet(o, q.id, 100 * n); o = kaydet(o, q.id, 200 * n); }
    o = kaydet(o, null, 5000 * n); o = kaydet(o, null, 5000 * n + 300_000);
    return donus(o, ad, true);
  });
  const sonuclar = [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]].map(s => { let p = y; for (const i of s) p = birlestir(p, paketler[i]!).p; saglam(p); return icerik(p); });
  for (const s of sonuclar) expect(s).toEqual(sonuclar[0]);
});
test('kilitli, elle seçilmiş ve silinmiş repliğin kaydı yalnız Tekrarlar’a ya da sahipsizlere gider', () => {
  let y = yonetmen(12), o = ac(gidis(y, 'Ayşe'));
  const [a, b, c, d] = metinliler(y, 'Ayşe') as [Replik, Replik, Replik, Replik];
  for (const q of [a, b, c, d]) o = kaydet(o, q.id, 500);
  y = kaydet(y, b.id); y = yap(y, I.alimSec(kaydet(y, b.id), b.id, kaydet(y, b.id).alimlar[0]!.id) && I.replikDegistir(y, b.id, { durum: 'secildi' }));
  y = yap(y, I.replikDegistir(y, a.id, { kilitli: true })); y = yap(y, I.replikSil(y, [c.id]));
  const m = donus(o, 'Ayşe');
  expect(donusSayilari(y, m)).toEqual({ kayit: 4, ayni: 0, kullanilacak: 1, tekrara: 2, eskiMetin: 0, sahipsiz: 1, yeniReplik: 0 });
  const s = birlestir(y, m);
  saglam(s.p);
  expect([s.s.kullanilan, s.s.tekrar, s.s.sahipsiz]).toEqual([1, 2, 1]);
  expect(yerler(s.p, a.id)).toEqual([]);
  expect(yerler(s.p, b.id)).toEqual(yerler(y, b.id));
  expect(s.p.replikler.find(r => r.id === b.id)!.durum).toBe('secildi');
  const sahipsiz = I.sahipsizAlimlar(s.p);
  expect(sahipsiz.length).toBe(1);
  expect(I.alimKonumu(s.p, sahipsiz[0]!)).toBe(c.giris + 500);
  expect(s.p.alimlar.every(x => x.oyuncu === null || (x.paket === m.id && x.etiket === 'Ayşe'))).toBe(true);
});
test('yönetmen metni değiştirdiyse eski metinle kayıt işaretlenir; zaman kayınca ses repliğe göre gelir', () => {
  let y = yonetmen(6), o = ac(gidis(y, 'Ayşe'));
  const q = metinliler(y, 'Ayşe')[0]!;
  o = kaydet(o, q.id, 250);
  y = yap(y, I.replikDegistir(y, q.id, { metin: 'bambaşka', giris: q.giris + 7777, cikis: q.cikis + 7777 }));
  const m = donus(o, 'Ayşe');
  expect(donusSayilari(y, m)).toMatchObject({ eskiMetin: 1, kullanilacak: 1 });
  const s = birlestir(y, m), a = s.p.alimlar[0]!;
  expect(a.etiket).toBe('Ayşe · eski metin');
  expect(a.replikSurum).toBeLessThan(s.p.replikler.find(r => r.id === q.id)!.surum);
  expect(s.p.klipler[0]!.bas).toBe(q.giris + 7777 + 250);
});
test('yeniden isteme iki tur döner: istek bir kez işler, yeni tekrar eskisinin yerine geçer', () => {
  let y = yonetmen(6), o = ac(gidis(y, 'Ayşe'));
  const q = metinliler(y, 'Ayşe')[0]!, bul = (p: Proje): Replik => p.replikler.find(r => r.id === q.id)!;
  o = kaydet(o, q.id); y = birlestir(y, donus(o, 'Ayşe')).p;
  for (const [tur, neden] of ['daha kızgın', 'daha alçak'].entries()) {
    y = yap(y, I.yenidenIste(y, q.id, neden));
    const g = gidis(y, 'Ayşe'), sayi = gidisIslemi(o, g);
    expect(sayi).toMatchObject({ yeni: 0, yeniden: 1, kalkan: 0 });
    const once = yerler(o); o = yap(o, sayi.islem);
    expect(bul(o)).toMatchObject({ durum: 'yeniden', yenidenNedeni: neden, ekler: { [YENIDEN_ISTEGI]: g.replikler.find(r => r.id === q.id)!.yeniden!.istek } });
    expect(yerler(o)).toEqual(once);
    o = kaydet(o, q.id, 900 + tur);
    expect(bul(o).durum).toBe('kaydedildi');
    const yine = gidisIslemi(o, gecir({ ...g, id: yeni(), yazildi: simdi() }));
    expect(yine.yeniden).toBe(0);
    expect(bul(yine.islem ? yap(o, yine.islem) : o).durum).toBe('kaydedildi');
    const s = birlestir(y, donus(o, 'Ayşe'));
    y = s.p;
    expect(s.s).toMatchObject({ kullanilan: 1 });
    expect(bul(y).durum).toBe('kaydedildi');
    expect(yerler(y, q.id)).toEqual(yerler(o, q.id));
    expect(y.alimlar.length).toBe(tur + 2);
  }
  saglam(y); saglam(o);
});
test('oyuncu istenmeden yeniden kaydedince kendi eski tekrarının yerine geçer, eski paket geç açılırsa yerinden etmez', () => {
  const y = yonetmen(6), q = metinliler(y, 'Ayşe')[0]!;
  let o = kaydet(ac(gidis(y, 'Ayşe')), q.id);
  const m1 = donus(o, 'Ayşe'); o = kaydet(o, q.id, 3000);
  const m2 = donus(o, 'Ayşe'), a = birlestir(birlestir(y, m1).p, m2), b = birlestir(birlestir(y, m2).p, m1);
  expect(yerler(a.p, q.id)).toEqual(yerler(o, q.id));
  expect(yerler(b.p, q.id)).toEqual(yerler(o, q.id));
  expect(a.p.alimlar.length).toBe(2);
});
test('oyuncunun kullanmadığı tekrar yönetmendeki klibin yerine geçmez, boş replikte ise kullanılır', () => {
  const y = yonetmen(6), q = metinliler(y, 'Ayşe')[0]!;
  let o = kaydet(ac(gidis(y, 'Ayşe')), q.id);
  const p = birlestir(y, donus(o, 'Ayşe')).p;
  o = kaydet(o, q.id, 700); o = yap(o, I.klipSil(o, o.klipler.map(k => k.id)));
  const m = donus(o, 'Ayşe', true), s = birlestir(p, m);
  expect(m.alimlar.some(a => a.kullanilan)).toBe(false);
  expect(s.s).toMatchObject({ ayni: 1, kullanilan: 0, tekrar: 1 });
  expect(yerler(s.p)).toEqual(yerler(p));
  expect(birlestir(y, m).s).toMatchObject({ kullanilan: 1, tekrar: 1 });
});
test('bölünmüş, kırpılmış, kaydırılmış ve güzelleştirilmiş klip aynı yerde ham sesiyle gelir', () => {
  const y = yonetmen(6), q = metinliler(y, 'Ayşe')[0]!;
  let o = kaydet(ac(gidis(y, 'Ayşe')), q.id, 100, 333, 90_000);
  o = yap(o, I.klipKirp(o, o.klipler[0]!.id, 'bas', o.klipler[0]!.bas + 1500));
  o = yap(o, I.klipBol(o, [o.klipler[0]!.id], o.klipler[0]!.bas + 20_001));
  o = yap(o, I.klipTasi(o, [o.klipler[1]!.id], 4321));
  o = yap(o, I.klipFade(o, o.klipler[1]!.id, 'cikis', 777)); o = yap(o, I.klipKazanc(o, o.klipler.map(k => k.id), 6));
  o = { ...o, klipler: o.klipler.map(k => ({ ...k, ekler: { ...k.ekler, 'resona.guzellestir': { belge: yeni() } } })) };
  const m = donus(o, 'Ayşe'), s = birlestir(y, m);
  expect(m.alimlar.length).toBe(1);
  expect(m.alimlar[0]!.klipler.length).toBe(2);
  expect(yerler(s.p)).toEqual(yerler(o));
  expect(s.p.klipler.every(k => k.kazanc === 0 && k.ekler?.['resona.guzellestir'] === undefined)).toBe(true);
  expect(JSON.stringify(m)).not.toContain('guzellestir');
  saglam(s.p);
});
test('serbest kayıt repliğiyle gelir, oyuncunun adına iz açılır, iki kez açmak bir şey eklemez', () => {
  const y = yonetmen(6), o = kaydet(ac(gidis(y, 'Ayşe')), null, 1234), m = donus(o, 'Ayşe Yılmaz');
  expect(donusSayilari(y, m)).toMatchObject({ kayit: 1, yeniReplik: 1, kullanilacak: 1 });
  const s = birlestir(y, m), k = s.p.karakterler.find(x => x.ad === 'Ayşe Yılmaz')!;
  expect(s.p.replikler.length).toBe(7);
  expect(s.p.izler.some(z => z.ad === 'Ayşe Yılmaz' && z.karakter === k.id)).toBe(true);
  expect(yerler(s.p)).toEqual(yerler(o));
  expect(birlestir(s.p, m).s.islem).toBeNull();
  saglam(s.p); saglam(I.uygula(s.p, s.s.islem!, 'geri'));
});
test('yalnız kullanılan tekrarlar ya da hepsi gider; çöpteki gitmez', () => {
  const y = yonetmen(6), q = metinliler(y, 'Ayşe')[0]!;
  let o = ac(gidis(y, 'Ayşe'));
  for (let i = 0; i < 4; i++) o = kaydet(o, q.id, i * 10);
  o = { ...o, alimlar: o.alimlar.map((a, i) => i === 0 ? { ...a, copte: true } : a) };
  expect(donus(o, 'Ayşe').alimlar.length).toBe(1);
  const m = donus(o, 'Ayşe', true);
  expect(m.alimlar.map(a => a.kullanilan)).toEqual([false, false, true]);
  const s = birlestir(y, m);
  expect(s.s).toMatchObject({ kullanilan: 1, tekrar: 2 });
  expect(yerler(s.p)).toEqual(yerler(o));
});
test('aynı kimlik başka sesle gelirse kopya eklenir, ikisi de kalır, ikinci açışta yeni bir şey olmaz', () => {
  const y = yonetmen(6), o = kaydet(ac(gidis(y, 'Ayşe')), metinliler(y, 'Ayşe')[0]!.id), m = donus(o, 'Ayşe'), p = birlestir(y, m).p;
  const m2: DonusManifesti = { ...m, id: yeni(), yazildi: simdi(), alimlar: m.alimlar.map(a => ({ ...a, dosya: { ...a.dosya, sha256: ozet('başka') } })) }, s = birlestir(p, m2);
  expect(s.p.alimlar.length).toBe(2);
  expect(new Set(s.p.alimlar.map(a => a.id)).size).toBe(2);
  expect(birlestir(s.p, m2).s.islem).toBeNull();
});
test('bozuk tekrar atlanır, sağlamlar gelir, düzgün paket sonradan eksik kalanı tamamlar', () => {
  const y = yonetmen(9);
  let o = ac(gidis(y, 'Ayşe'));
  for (const q of metinliler(o, 'Ayşe')) o = kaydet(o, q.id);
  const m = donus(o, 'Ayşe'), b = m.alimlar[1]!, s = donusIslemi(y, m, sesler(m, new Set([b.id]))), p = yap(y, s.islem);
  expect(s.kullanilan).toBe(2);
  expect(p.alimlar.some(a => a.id === b.id)).toBe(false);
  const t = birlestir(p, m);
  expect(t.s).toMatchObject({ ayni: 2, kullanilan: 1 });
  expect(yerler(t.p)).toEqual(yerler(o));
});
test('güncelleme oyuncunun kayıtlarına ve kliplerine dokunmaz; metin, zaman, kişi işlenir, silinen boş replik kalkar', () => {
  let y = yonetmen(12), o = ac(gidis(y, 'Ayşe'));
  const [a, b, c, d] = metinliler(y, 'Ayşe') as [Replik, Replik, Replik, Replik];
  o = kaydet(o, a.id, 40); o = kaydet(o, b.id, 50); o = kaydet(o, c.id, 60);
  y = yap(y, I.replikDegistir(y, a.id, { metin: 'yeni söz', not: 'fısıltı' })); y = yap(y, I.replikDegistir(y, b.id, { giris: b.giris + 5000, cikis: b.cikis + 5000 }));
  y = yap(y, I.replikSil(y, [c.id, d.id])); y = yap(y, I.replikEkle(y, { giris: 10, cikis: 900, metin: 'en baş', karakter: kisi(y, 'Ayşe') }));
  const once = yerler(o), g = gidis(y, 'Ayşe'), s = gidisIslemi(o, g), z = yap(o, s.islem), bul = (id: Kimlik): Replik | undefined => z.replikler.find(r => r.id === id);
  expect(s).toMatchObject({ yeni: 1, yeniden: 1, kalkan: 1, kalanKayit: 1 });
  expect(yerler(z)).toEqual(once);
  expect(z.alimlar.length).toBe(3);
  expect(bul(a.id)).toMatchObject({ metin: 'yeni söz', not: 'fısıltı', durum: 'yeniden', yenidenNedeni: METIN_DEGISTI });
  expect(bul(b.id)!.giris).toBe(b.giris + 5000);
  expect(bul(c.id)).toBeDefined();
  expect(bul(d.id)).toBeUndefined();
  expect(z.replikler[0]!.metin).toBe('en baş');
  expect(I.uygula(z, s.islem!, 'geri')).toEqual(o);
  expect(gidisIslemi(z, g).islem).toBeNull();
  expect(I.yerindeKalanlar(z).size).toBe(1);
  const m = donus(z, 'Ayşe'), k = m.alimlar.find(x => x.replik === b.id)!;
  expect(k.ankraj).toBe(50);
  expect(m.alimlar.find(x => x.replik === a.id)!.eskiMetin).toBe(true);
  const t = yap(z, I.kayitlariTasi(z)); expect(yerler(birlestir(y, donus(t, 'Ayşe')).p, b.id)).toEqual(yerler(t, b.id));
  saglam(z);
});
test('oyuncunun kendi düzelttiği metin yönetmen değiştirmedikçe kalır', () => {
  const y = yonetmen(3), q = metinliler(y, 'Ayşe')[0]!, o0 = ac(gidis(y, 'Ayşe')), o = yap(o0, I.replikDegistir(o0, q.id, { metin: 'benim sözüm' }));
  const s = gidisIslemi(o, gidis(y, 'Ayşe'));
  expect(yap(o, s.islem).replikler.find(r => r.id === q.id)!.metin).toBe('benim sözüm');
  expect(s.yeniden).toBe(0);
});
test('oyuncunun kişileri değişince gereksiz olanlar açılır, kaydı olan kapanmaz', () => {
  const y = yonetmen(6);
  let o = ac(gidis(y, 'Ayşe'));
  const a = metinliler(o, 'Ayşe'), b = metinliler(o, 'Mehmet');
  o = kaydet(o, a[0]!.id);
  const z = ac(gidis(y, 'Mehmet'), o), durum = (id: Kimlik): string => z.replikler.find(r => r.id === id)!.durum;
  expect([durum(a[0]!.id), durum(a[1]!.id), durum(b[0]!.id)]).toEqual(['kaydedildi', 'gereksiz', 'bos']);
});
test('oran korunur; bağsız proje dönüş paketi veremez; eski gidiş paketi tanınır', () => {
  const p0 = bosProje('x', 44100), y = yap(p0, I.replikKisi(yap(p0, I.replikEkle(p0, { giris: 0, cikis: 44100, metin: 'a' })), '', 'Ayşe') ?? I.replikEkle(p0, { giris: 0, cikis: 44100, metin: 'a' })), eski = gecir(gidisManifesti(y, { kisi: 'Ayşe', karakterler: [], video: false }, yeni(), simdi(), null)), o = ac({ ...eski, id: yeni(), yazildi: simdi() });
  expect(o.oran).toBe(44100);
  expect(o.replikler[0]!.durum).toBe('bos');
  expect(dahaYenisiAcilmis(o, eski)).toBe(true);
  expect(dahaYenisiAcilmis(o, { ...eski, yazildi: simdi() })).toBe(false);
  expect(() => donusHazirla(y, { kisi: 'x', hepsi: true }, yeni(), simdi())).toThrow(/ekip paketinden açılmadı/);
});
test('metinsiz replik gitmez, pakette kişisel yer bilgisi yok', () => {
  let y = kaydet(yonetmen(3), null);
  y = { ...y, medya: y.medya.map(m => ({ ...m, ad: 'D:\\gizli\\ses.wav' })) };
  const g = gidis(y, 'Ayşe');
  expect(g.replikler.length).toBe(3);
  let o = ac(g); o = kaydet(o, metinliler(o, 'Ayşe')[0]!.id); o = { ...o, medya: o.medya.map(m => ({ ...m, ad: 'D:\\gizli\\a.wav' })) };
  expect(JSON.stringify([g, donus(o, 'Ayşe')])).not.toMatch(/gizli|medya\/kayit/);
});
test('dosya adları düzgün ve tekildir', () => {
  expect(paketDosyaAdi('gidis', 'Bölüm: 1', 'Ayşe/Can')).not.toMatch(/[:/\\]/);
  expect(paketDosyaAdi('donus', 'Bölüm 1', 'Ayşe')).toBe('Bölüm 1 - Ayşe kayıtları');
  let o = ac(gidis(yonetmen(3), 'Ayşe'));
  const q = metinliler(o, 'Ayşe')[0]!; o = kaydet(kaydet(o, q.id), q.id);
  expect(donus(o, 'Ayşe', true).alimlar.map(a => a.dosya.yol)).toEqual([`kayitlar/${q.no} - Ayşe - tekrar 1.wav`, `kayitlar/${q.no} - Ayşe - tekrar 2.wav`]);
});
test('tutarsız paket reddedilir, yeni sürüm sade söylenir', () => {
  const y = yonetmen(3), g = gidis(y, 'Ayşe'), o = kaydet(ac(g), metinliler(y, 'Ayşe')[0]!.id), d = donus(o, 'Ayşe'), a = d.alimlar[0]!;
  const kotu: unknown[] = [null, [], {}, 'x', { ...g, bicim: 'x' }, { ...g, surum: 'x' }, { ...g, tur: 'baska' }, { ...g, id: '../x' }, { ...g, proje: { ...g.proje, oran: 1 } }, { ...g, secilen: [yeni()] }, { ...g, replikler: [...g.replikler, g.replikler[0]] }, { ...g, replikler: [{ ...g.replikler[0], cikis: -1 }] }, { ...g, replikler: [{ ...g.replikler[0], karakter: yeni() }] }, { ...g, replikler: [{ ...g.replikler[0], giris: 1e300 }] }, { ...g, kisi: 'x'.repeat(5000) },
    { ...g, video: { yol: 'v', boy: -1, sha256: a.dosya.sha256, ad: 'v', bas: 0, ilkKare: 0 } }, { ...d, gonderen: 5 }, { ...d, alimlar: [a, a] }, { ...d, alimlar: [a, { ...a, id: yeni() }] }, { ...d, alimlar: [{ ...a, replik: yeni() }] }, { ...d, alimlar: [{ ...a, dosya: { ...a.dosya, sha256: 'x' } }] }, { ...d, alimlar: [{ ...a, dosyaBoy: 0.5 }] }, { ...d, alimlar: [{ ...a, klipler: [{ bas: 0, uzunluk: 0, icerikBas: 0, girisFade: null, cikisFade: null }] }] }];
  for (const [i, x] of kotu.entries()) expect(() => paketOku(x), String(i)).toThrow();
  expect(() => paketOku({ ...g, surum: [2, 0] })).toThrow(PaketHatasi);
  expect(() => paketOku({ ...g, surum: [2, 0] })).toThrow(/Resona’yı güncelle/);
  expect(paketOku({ ...g, surum: [1, 9], bilinmeyen: 1 }).id).toBe(g.id);
});
test('rastgele kullanımda klip ve tekrar kaybolmaz', () => {
  for (let t = 1; t <= 25; t++) {
    const r = rast(t);
    let y = yonetmen(9, t);
    const oy = KISILER.map(ad => ({ ad, p: ac(gidis(y, ad)) }));
    for (let adim = 0; adim < 12; adim++) {
      const o = oy[tam(r, 0, 2)]!, l = metinliler(o.p, o.ad), q = l.length ? l[tam(r, 0, l.length - 1)]! : undefined, ne = tam(r, 0, 5);
      if (ne <= 1) o.p = kaydet(o.p, ne === 0 && r() < 0.3 ? null : q?.id ?? null, tam(r, -3000, 3000), tam(r, 0, 100));
      else if (ne === 2) { const x = y.replikler[tam(r, 0, y.replikler.length - 1)]!, i = r() < 0.4 ? I.yenidenIste(y, x.id, 'tekrar') : r() < 0.5 ? I.replikDegistir(y, x.id, { giris: x.giris + 100, cikis: x.cikis + 100, metin: x.metin && `${x.metin}.` }) : I.replikDegistir(y, x.id, { kilitli: !x.kilitli }); if (i) y = yap(y, i); }
      else if (ne === 3) { const once = yerler(o.p), n = o.p.alimlar.length, i = gidisIslemi(o.p, gidis(y, o.ad)).islem; if (i) o.p = yap(o.p, i); expect(yerler(o.p)).toEqual(once); expect(o.p.alimlar.length).toBe(n); }
      else if (o.p.alimlar.length) {
        const m = donus(o.p, o.ad, r() < 0.5), sayi = donusSayilari(y, m), kilitli = y.replikler.filter(x => x.kilitli), once = kilitli.map(x => yerler(y, x.id)), sahalar = new Set(y.medya.map(x => x.sha256)), s = birlestir(y, m);
        expect([s.s.kullanilan, s.s.tekrar, s.s.sahipsiz, s.s.ayni, s.s.yeniReplik]).toEqual([sayi.kullanilacak, sayi.tekrara, sayi.sahipsiz, sayi.ayni, sayi.yeniReplik]);
        if (s.s.islem) { const geri = I.uygula(s.p, s.s.islem, 'geri'); expect(geri.klipler).toEqual(y.klipler); expect(geri.replikler).toEqual(y.replikler); expect(geri.izler).toEqual(y.izler); }
        y = s.p;
        expect(kilitli.map(x => yerler(y, x.id))).toEqual(once);
        for (const h of [...sahalar, ...m.alimlar.map(a => a.dosya.sha256)]) expect(y.medya.some(x => x.sha256 === h)).toBe(true);
        expect(donusPlani(y, m).every(x => x.ne === 'ayni')).toBe(true);
      }
      saglam(y); saglam(o.p);
    }
  }
});
test('10.000 replik ve 2.000 tekrar hızlı birleşir', () => {
  const p0 = bosProje('büyük', 48000), k = { id: yeni(), ad: 'Ayşe', renk: '#4C8DFF', tarif: '', oyuncu: null }, replikler: Replik[] = Array.from({ length: 10_000 }, (_, i) => ({ ...I.bosReplik(i + 1, k.id, i * 1000, i * 1000 + 900, `s${i}`) })), y: Proje = { ...p0, karakterler: [...p0.karakterler, k], replikler };
  const o = ac(gidis(y, 'Ayşe'));
  const m: DonusManifesti = { ...donus(kaydet(o, replikler[0]!.id), 'Ayşe'), replikler: gidis(y, 'Ayşe').replikler };
  const a = m.alimlar[0]!, buyuk = gecir({ ...m, alimlar: Array.from({ length: 2000 }, (_, i) => ({ ...a, id: yeni(), replik: replikler[i]!.id, dosya: { ...a.dosya, yol: `k/${i}.wav`, sha256: ozet(String(i)) } })) }), t = performance.now(), s = donusIslemi(y, buyuk, sesler(buyuk));
  expect(s.kullanilan).toBe(2000);
  console.log(`2000 tekrar: ${Math.round(performance.now() - t)} ms`);
}, 120_000);
const bulR = (p: Proje, id: Kimlik): Replik => p.replikler.find(r => r.id === id)!;
const uzak = (p: Proje, id: Kimlik): number[] => I.replikKlipleri(p, id).map(k => k.bas - bulR(p, id).giris).sort((a, b) => a - b);
const klipOf = (p: Proje, id: Kimlik): Kimlik => I.replikKlipleri(p, id)[0]!.id;
const guncelle = (y: Proje, o: Proje): Proje => { const g = gidis(y, 'Ayşe'), z = ac(g, o), s = gidisIslemi(z, g); expect(s.islem).toBeNull(); expect([s.yeni, s.degisen, s.yeniden, s.kalkan]).toEqual([0, 0, 0, 0]); return z; };
function birlesik(...kaylar: number[]): { y: Proje; o: Proje; q: Replik } {
  let y = yonetmen(6), o = ac(gidis(y, 'Ayşe'));
  const q = metinliler(y, 'Ayşe')[0]!;
  for (const k of kaylar) o = kaydet(o, q.id, k);
  y = birlestir(y, donus(o, 'Ayşe', true)).p;
  return { y, o, q };
}
test('b1: düzeltilen istek notu oyuncuya gider, metin de değişse not ezilmez, bitmiş iş yeniden açılmaz', () => {
  let { y, o, q } = birlesik(100);
  y = yap(y, I.yenidenIste(y, q.id, 'daha kızgın')); o = guncelle(y, o);
  y = yap(y, I.yenidenIste(y, q.id, 'çok daha sakin'));
  expect(gidisIslemi(o, gidis(y, 'Ayşe'))).toMatchObject({ degisen: 0, yeniden: 1 });
  o = guncelle(y, o); expect(bulR(o, q.id)).toMatchObject({ durum: 'yeniden', yenidenNedeni: 'çok daha sakin' });
  const biten = kaydet(o, q.id, 700), y2 = yap(y, I.yenidenIste(y, q.id, 'başka not'));
  expect(gidisIslemi(biten, gidis(y2, 'Ayşe')).yeniden).toBe(0); expect(bulR(guncelle(y2, biten), q.id).durum).toBe('kaydedildi');
  y = yap(y, I.replikDegistir(y, q.id, { metin: 'yepyeni söz' })); o = guncelle(y, o);
  expect(bulR(o, q.id)).toMatchObject({ metin: 'yepyeni söz', durum: 'yeniden', yenidenNedeni: 'çok daha sakin' });
  y = yap(y, I.yenidenVazgec(y, q.id)); o = guncelle(y, o);
  expect(bulR(o, q.id)).toMatchObject({ durum: 'yeniden', yenidenNedeni: METIN_DEGISTI });
  o = guncelle(y, kaydet(o, q.id, 800)); expect(bulR(o, q.id).durum).toBe('kaydedildi');
});
test('b1: vazgeçilen istek geri alınıp yeniden gönderilince oyuncuya yine gelir', () => {
  let { y, o, q } = birlesik(100);
  y = yap(y, I.yenidenIste(y, q.id, METIN_DEGISTI)); const acik = y; o = guncelle(y, o);
  y = yap(y, I.yenidenVazgec(y, q.id)); o = guncelle(y, o); expect(bulR(o, q.id).durum).toBe('kaydedildi');
  o = guncelle(acik, o); expect(bulR(o, q.id).durum).toBe('yeniden');
});
test('b2: isteği görmeden ya da karşılamadan gönderilen paket isteği kapatmaz, eldeki kaydı yerinden etmez', () => {
  const kos = (hazirla: (o: Proje, y: Proje, q: Replik) => { m: DonusManifesti; y: Proje }): void => {
    const y0 = yonetmen(6), q = metinliler(y0, 'Ayşe')[0]!, { m, y } = hazirla(ac(gidis(y0, 'Ayşe')), y0, q), once = yerler(y, q.id);
    expect(donusSayilari(y, m)).toMatchObject({ kullanilacak: 0, tekrara: 1 });
    const s = birlestir(y, m); expect(s.s).toMatchObject({ kullanilan: 0, tekrar: 1, yerlesen: 0 });
    expect(bulR(s.p, q.id)).toMatchObject({ durum: 'yeniden', yenidenNedeni: 'daha kızgın' }); expect(yerler(s.p, q.id)).toEqual(once); expect(birlestir(s.p, m).s.islem).toBeNull();
  };
  const iste = (y: Proje, id: Kimlik): Proje => yap(y, I.yenidenIste(y, id, 'daha kızgın'));
  kos((o, y, q) => { o = kaydet(o, q.id, 100); const m = donus(o, 'Ayşe'); o = kaydet(o, q.id, 900); return { m, y: iste(birlestir(y, donus(o, 'Ayşe')).p, q.id) }; });
  kos((o, y, q) => { o = kaydet(o, q.id, 100); y = iste(birlestir(y, donus(o, 'Ayşe')).p, q.id); return { m: donus(kaydet(o, q.id, 700), 'Ayşe'), y }; });
  kos((o, y, q) => { o = kaydet(o, q.id, 100); y = iste(birlestir(y, donus(o, 'Ayşe')).p, q.id); return { m: donus(guncelle(y, kaydet(o, q.id, 700)), 'Ayşe'), y }; });
});
test('b3: replik oynadıktan sonra dönen kayıt, oyuncunun klibi hangi yere göre duruyorsa oradan ölçülür', () => {
  const kos = (hazirla: (o: Proje, id: Kimlik) => Proje, sonra: (o: Proje, id: Kimlik) => Proje = o => o): number[] => {
    let { y, o, q } = birlesik(0);
    o = hazirla(o, q.id); y = yap(y, I.replikDegistir(y, q.id, { giris: q.giris + 24_000, cikis: q.cikis + 24_000 })); y = yap(y, I.klipSil(y, y.klipler.map(k => k.id)));
    o = sonra(guncelle(y, o), q.id);
    const m = { ...donus(o, 'Ayşe') }; return uzak(birlestir({ ...y, alimlar: [], belgeler: [], medya: [] }, m).p, q.id);
  };
  const tasi = (n: number) => (o: Proje, id: Kimlik): Proje => yap(o, I.klipTasi(o, [klipOf(o, id)], n));
  expect(kos(o => o)).toEqual([0]);
  expect(kos(tasi(480))).toEqual([480]);
  expect(kos((o, id) => { o = yap(o, I.klipBol(o, [klipOf(o, id)], bulR(o, id).giris + 20_000)); return yap(o, I.klipTasi(o, [I.replikKlipleri(o, id)[1]!.id], 480)); })).toEqual([0, 20_480]);
  expect(kos(o => ({ ...o, klipler: o.klipler.map(k => ({ ...k, kilit: 'tam' as const })) }))).toEqual([0]);
  expect(kos(o => o, tasi(24_300))).toEqual([300]);
});
test('b4: istenince oyuncunun seçtiği eski tekrar yönetmende de yerine konur, ses yinelenmez', () => {
  let { y, o, q } = birlesik(100, 900);
  expect(uzak(y, q.id)).toEqual([900]);
  y = yap(y, I.yenidenIste(y, q.id, 'öteki daha iyiydi')); o = guncelle(y, o); o = yap(o, I.alimSec(o, q.id, o.alimlar[0]!.id));
  const m = donus(o, 'Ayşe'); expect(donusSayilari(y, m)).toMatchObject({ kayit: 1, ayni: 1, kullanilacak: 0, yenidenKonacak: 1 });
  const s = birlestir(y, m); expect(s.s).toMatchObject({ yerlesen: 1, kullanilan: 0, ayni: 1 });
  expect(uzak(s.p, q.id)).toEqual([100]); expect(bulR(s.p, q.id).durum).toBe('kaydedildi');
  expect([s.p.alimlar.length, s.p.medya.length, s.p.belgeler.length]).toEqual([y.alimlar.length, y.medya.length, y.belgeler.length]);
  expect(birlestir(s.p, m).s.islem).toBeNull(); expect(donusSayilari(s.p, m).yenidenKonacak).toBeUndefined();
  expect(I.uygula(s.p, s.s.islem!, 'geri')).toEqual(y); saglam(s.p);
  const kilitli = yap(y, I.replikDegistir(y, q.id, { kilitli: true })); expect(birlestir(kilitli, m).s.islem).toBeNull();
  const g = gidis(s.p, 'Ayşe'); expect(g.replikler.find(r => r.id === q.id)!.yeniden).toBeNull();
});
test('b5: paketten gelen klip aynı izdeki sonraki repliğin başını örtmez, kısaldığı söylenir', () => {
  for (const istekli of [false, true]) {
    const p0 = bosProje('x', 48000), y0 = yap(p0, I.replikEkle(p0, { giris: 48_000, cikis: 105_600, metin: 'bir' })); let y = yap(y0, I.replikKisi(y0, y0.replikler[0]!.id, 'Ayşe')); y = yap(y, I.replikEkle(y, { giris: 144_000, cikis: 201_600, metin: 'iki', karakter: kisi(y, 'Ayşe') }));
    const [a, b] = y.replikler as [Replik, Replik]; let o = kaydet(kaydet(ac(gidis(y, 'Ayşe')), a.id, 0, 0, 91_200), b.id);
    y = birlestir(y, donus(o, 'Ayşe')).p; y = yap(y, I.replikDegistir(y, b.id, { giris: 115_200, cikis: 172_800 })); y = yap(y, I.klipTasi(y, [klipOf(y, b.id)], -28_800));
    if (istekli) { y = yap(y, I.yenidenIste(y, a.id, 'x')); o = guncelle(y, o); }
    const s = birlestir(y, donus(kaydet(o, a.id, 0, 0, 91_200), 'Ayşe')), k = I.replikKlipleri(s.p, a.id)[0]!;
    expect(s.s).toMatchObject({ kullanilan: 1, kisalan: 1 }); expect([k.bas, k.bas + k.uzunluk, k.icerikBas]).toEqual([48_000, 115_200, 0]);
    expect(I.ortulenler(s.p, k)).toEqual([]); expect(I.ortulenler(s.p, I.replikKlipleri(s.p, b.id)[0]!)).toEqual([]); saglam(s.p);
  }
});
test('b6, o3: elle seçilen tekrar iste ve vazgeçten sonra da yeni pakette yerinde kalır', () => {
  let { y, o, q } = birlesik(100, 900);
  y = yap(y, I.alimSec(y, q.id, y.alimlar[0]!.id)); y = yap(y, I.yenidenIste(y, q.id, 'x')); y = yap(y, I.yenidenIste(y, q.id, 'y')); y = yap(y, I.yenidenVazgec(y, q.id));
  const s = birlestir(y, donus(kaydet(o, q.id, 1700), 'Ayşe'));
  expect(s.s).toMatchObject({ kullanilan: 0, tekrar: 1 }); expect(uzak(s.p, q.id)).toEqual([100]); expect(bulR(s.p, q.id).durum).toBe('secildi');
});
test('b7: serbest kayda sonradan yazılan söz oyuncudan yeniden istenmez, söz sonra değişirse istenir', () => {
  let y = yonetmen(6), o = kaydet(ac(gidis(y, 'Ayşe')), null, 1234);
  y = birlestir(y, donus(o, 'Ayşe')).p;
  const s = y.replikler.find(r => !r.metin)!; y = yap(y, I.replikDegistir(y, s.id, { metin: 'of be' }));
  expect(gidisIslemi(o, gidis(y, 'Ayşe'))).toMatchObject({ degisen: 1, yeniden: 0 });
  o = guncelle(y, o); expect(bulR(o, s.id)).toMatchObject({ metin: 'of be', durum: 'kaydedildi' });
  expect(donus(o, 'Ayşe').alimlar[0]).toMatchObject({ metin: 'of be', eskiMetin: false });
  y = yap(y, I.replikDegistir(y, s.id, { metin: 'of ya' })); o = guncelle(y, o); expect(bulR(o, s.id)).toMatchObject({ durum: 'yeniden', yenidenNedeni: METIN_DEGISTI });
});
test('b8, o1: geri alınan birleştirme aynı paketle tek adımda yerine konur, silinen klip yeni pakette geri gelmez', () => {
  let y = yonetmen(9), o = ac(gidis(y, 'Ayşe'));
  const l = metinliler(o, 'Ayşe'); for (const q of l) o = kaydet(o, q.id, 300);
  o = kaydet(o, null, 700_000);
  const m = donus(o, 'Ayşe'), s = birlestir(y, m), geri = I.uygula(s.p, s.s.islem!, 'geri');
  expect(donusSayilari(s.p, m).yenidenKonacak).toBeUndefined();
  expect(geri.klipler).toEqual([]); expect(donusSayilari(geri, m)).toMatchObject({ kayit: 4, ayni: 4, kullanilacak: 0, yenidenKonacak: 4, yeniReplik: 1 });
  const t = birlestir(geri, m); expect(t.s).toMatchObject({ yerlesen: 4, kullanilan: 0, tekrar: 0, yeniReplik: 1 }); expect(t.s.islem!.kalici).toBeUndefined();
  expect(yerler(t.p)).toEqual(yerler(s.p)); expect([t.p.alimlar.length, t.p.medya.length]).toEqual([4, 4]); expect(t.p.replikler.map(r => [r.id, r.durum])).toEqual(s.p.replikler.map(r => [r.id, r.durum])); saglam(t.p);
  expect(birlestir(t.p, m).s.islem).toBeNull(); expect(I.uygula(t.p, t.s.islem!, 'geri')).toEqual(geri);
  const nokta = yap(s.p, I.farkIslemi(s.p, y, 'nokta')); expect(yerler(birlestir(nokta, m).p)).toEqual(yerler(s.p));
  y = yap(s.p, I.klipSil(s.p, [klipOf(s.p, l[0]!.id)])); o = kaydet(o, l[1]!.id, 900);
  const m2 = donus(o, 'Ayşe'); expect(donusSayilari(y, m2)).toMatchObject({ ayni: 3, kullanilacak: 1 }); expect(donusSayilari(y, m2).yenidenKonacak).toBeUndefined();
  const u = birlestir(y, m2); expect(u.s).toMatchObject({ yerlesen: 0, kullanilan: 1 }); expect(yerler(u.p, l[0]!.id)).toEqual([]); expect(yerler(u.p, l[1]!.id)).toEqual(yerler(o, l[1]!.id));
});
test('e1: geri alınan birleştirme sonraki karışık pakette de yerine gelir, elle boşaltılan replik boş kalır', () => {
  const y0 = yonetmen(12); let o = ac(gidis(y0, 'Ayşe'));
  const l = metinliler(o, 'Ayşe'); for (const q of l.slice(0, 3)) o = kaydet(o, q.id, 300); o = kaydet(o, null, 900_000);
  const m = donus(o, 'Ayşe'), s = birlestir(y0, m), geri = I.uygula(s.p, s.s.islem!, 'geri');
  for (const x of s.p.alimlar) expect(x.ekler![BEKLER]).toBeUndefined();
  for (const x of geri.alimlar) expect(x.ekler![BEKLER]).toBe(true);
  o = kaydet(kaydet(o, l[0]!.id, 900), l[3]!.id, 200); const m2 = donus(o, 'Ayşe');
  expect(donusSayilari(geri, m2)).toMatchObject({ kayit: 5, ayni: 3, kullanilacak: 2, yenidenKonacak: 3, yeniReplik: 1 });
  const t = birlestir(geri, m2); expect(t.s).toMatchObject({ kullanilan: 2, yerlesen: 3, ayni: 3, tekrar: 0 }); saglam(t.p);
  for (const q of l) expect(yerler(t.p, q.id)).toEqual(yerler(o, q.id));
  expect(t.p.alimlar.some(x => x.ekler![BEKLER] !== undefined)).toBe(false); expect(birlestir(t.p, m2).s.islem).toBeNull();
  const t0 = I.uygula(t.p, t.s.islem!, 'geri'); expect({ ...t0, medya: [], belgeler: [], alimlar: t0.alimlar.slice(0, 4) }).toEqual({ ...geri, medya: [], belgeler: [] }); expect(I.uygula(t0, t.s.islem!, 'ileri')).toEqual(t.p);
  const bosalt = (p: Proje, id: Kimlik): Proje => yap(p, I.klipSil(p, I.replikKlipleri(p, id).map(k => k.id))), secili = yap(geri, I.alimSec(geri, l[1]!.id, geri.alimlar.find(x => x.replik === l[1]!.id)!.id));
  for (const p of [bosalt(s.p, l[1]!.id), bosalt(secili, l[1]!.id), bosalt(kaydet(geri, l[1]!.id, 50), l[1]!.id)]) { const z = birlestir(p, m2); expect(yerler(z.p, l[1]!.id)).toEqual([]); expect(donusSayilari(z.p, m2).yenidenKonacak).toBeUndefined(); expect(birlestir(z.p, m2).s.islem).toBeNull(); }
});
test('e1: geri alınan ikinci kayıt sonraki pakette eskisinin yerine yine geçer, yönetmenin kendi kaydına dokunmaz', () => {
  let { y, o, q } = birlesik(100); const eski = y, baska = metinliler(y, 'Ayşe')[1]!;
  o = kaydet(o, q.id, 900); const m = donus(o, 'Ayşe'), s = birlestir(y, m); y = I.uygula(s.p, s.s.islem!, 'geri'); expect(uzak(y, q.id)).toEqual([100]);
  const m2 = donus(kaydet(o, baska.id, 0), 'Ayşe'), t = birlestir(y, m2); expect(donusSayilari(y, m2)).toMatchObject({ kullanilacak: 1, yenidenKonacak: 1 }); expect(uzak(t.p, q.id)).toEqual([900]); expect(birlestir(t.p, m2).s.islem).toBeNull(); expect(I.uygula(t.p, t.s.islem!, 'geri').klipler).toEqual(eski.klipler);
  const kendi = kaydet(y, q.id, 40), secilen = yap(y, I.replikDegistir(y, q.id, { durum: 'onaylandi' })); expect(uzak(birlestir(kendi, m2).p, q.id)).toEqual([40]); expect(uzak(birlestir(secilen, m2).p, q.id)).toEqual([100]);
});
test('e1: birleştirme geri alındıktan sonra oyuncu eski tekrarına dönerse o konur, elle silinen dönmez', () => {
  const y = yonetmen(9); let o = ac(gidis(y, 'Ayşe')); const [q, b] = metinliler(o, 'Ayşe') as [Replik, Replik];
  o = kaydet(o, q.id, 100); const ilk = donus(o, 'Ayşe'); o = kaydet(o, q.id, 200);
  const s = birlestir(y, donus(o, 'Ayşe', true)), geri = I.uygula(s.p, s.s.islem!, 'geri');
  o = kaydet(yap(o, I.alimSec(o, q.id, o.alimlar[0]!.id)), b.id);
  for (const hepsi of [true, false]) { const m = donus(o, 'Ayşe', hepsi), t = birlestir(geri, m); expect(t.s).toMatchObject({ kullanilan: 1, yerlesen: 1 }); expect(uzak(t.p, q.id)).toEqual([100]); expect(birlestir(t.p, m).s.islem).toBeNull(); expect(t.p.alimlar.some(x => x.ekler![BEKLER] !== undefined)).toBe(false); }
  const a = birlestir(y, ilk).p, silik = yap(a, I.klipSil(a, a.klipler.map(k => k.id))), o2 = kaydet(o, b.id, 40);
  const u = birlestir(silik, donus(o, 'Ayşe', true)), g = I.uygula(u.p, u.s.islem!, 'geri'); expect(uzak(birlestir(g, donus(o2, 'Ayşe')).p, q.id)).toEqual([]);
});
test('e1: silinen repliğin bekleyen kaydı sonraki pakette satırı geri getirmez', () => {
  let y = yonetmen(6), o = kaydet(ac(gidis(y, 'Ayşe')), null, 1234); const f = o.replikler.find(r => !r.metin)!;
  y = birlestir(y, donus(o, 'Ayşe')).p; o = kaydet(o, f.id, 50); const s = birlestir(y, donus(o, 'Ayşe')), geri = I.uygula(s.p, s.s.islem!, 'geri');
  const i = I.replikSil(geri, [f.id])!, silik = yap(geri, i); expect(silik.alimlar.some(a => a.ekler![BEKLER] !== undefined)).toBe(false); expect(I.uygula(silik, i, 'geri')).toEqual(geri);
  const z = birlestir(silik, donus(kaydet(o, metinliler(o, 'Ayşe')[0]!.id), 'Ayşe')); expect(z.s).toMatchObject({ kullanilan: 1, yerlesen: 0, yeniReplik: 0 }); expect(z.p.replikler.some(r => r.id === f.id)).toBe(false);
});
test('d2: bölünmüş kaydın ilk parçası güncellemeden sonra silinirse kalan parça yerinde kalır', () => {
  for (const [replik, itme] of [[24_000, 14_400], [4800, 14_400], [-24_000, -14_400]] as const) {
    let { y, o, q } = birlesik(0); const parcalar = () => [...I.replikKlipleri(o, q.id)].sort((a, b) => a.icerikBas - b.icerikBas);
    o = yap(o, I.klipBol(o, [klipOf(o, q.id)], bulR(o, q.id).giris + 12_000)); o = yap(o, I.klipTasi(o, [parcalar()[1]!.id], itme));
    y = yap(y, I.replikDegistir(y, q.id, { giris: q.giris + replik, cikis: q.cikis + replik })); o = guncelle(y, o); o = yap(o, I.klipSil(o, [parcalar()[0]!.id]));
    expect(donus(o, 'Ayşe').alimlar[0]!.klipler.map(k => k.bas)).toEqual([12_000 + itme]);
  }
});
test('d3: silinen klip karışık pakette de aynı paketin ikinci açılışında da önerilmez, yalnız o paketin getirdiği geri konur', () => {
  const { y, o, q } = birlesik(100), bos = yap(y, I.klipSil(y, y.klipler.map(k => k.id))), b = metinliler(y, 'Ayşe')[1]!, m = donus(kaydet(o, b.id, 0), 'Ayşe'), s = birlestir(bos, m);
  expect(s.s).toMatchObject({ ayni: 1, kullanilan: 1, yerlesen: 0 }); expect(donusSayilari(s.p, m)).toEqual({ kayit: 2, ayni: 2, kullanilacak: 0, tekrara: 0, sahipsiz: 0, eskiMetin: 0, yeniReplik: 0 }); expect(birlestir(s.p, m).s.islem).toBeNull();
  for (const p of [I.uygula(s.p, s.s.islem!, 'geri'), yap(s.p, I.farkIslemi(s.p, bos, 'nokta'))]) { expect(donusPlani(p, m).filter(x => x.yerlesen).map(x => x.q.id)).toEqual([b.id]); const t = birlestir(p, m); expect(yerler(t.p, q.id)).toEqual([]); expect(yerler(t.p, b.id)).toEqual(yerler(s.p, b.id)); }
  expect(donusSayilari(bos, donus(o, 'Ayşe')).yenidenKonacak).toBeUndefined();
});
test('rastgele birleştir, geri al, sil, yinele: ikinci açış boş, bekleyen kayıt her pakette yerine gelir, silinen gelmez', () => {
  let konan = 0, silinen = 0;
  for (let t = 1; t <= 60; t++) {
    const r = rast(t * 7919); let y = yonetmen(12, t), o = ac(gidis(y, 'Ayşe')); const l = metinliler(o, 'Ayşe').map(q => q.id), paketler: DonusManifesti[] = [], gecmis: { i: Islem; bekleyen: Set<Kimlik>; bosalan: Set<Kimlik> }[] = []; let bekleyen = new Set<Kimlik>(), bosalan = new Set<Kimlik>();
    for (let n = 0; n < 24; n++) {
      const ne = tam(r, 0, 9), dolu = l.filter(q => I.replikKlipleri(y, q).length), sakla = (i: Islem): void => { gecmis.push({ i, bekleyen, bosalan }); };
      if (ne < 4) o = kaydet(o, sec(r, l), tam(r, -3000, 3000));
      else if (ne === 4 && dolu.length) { const q = sec(r, dolu), i = I.klipSil(y, I.replikKlipleri(y, q).map(k => k.id))!; sakla(i); y = yap(y, i); bekleyen = new Set([...bekleyen].filter(x => x !== q)); bosalan = new Set([...bosalan, q]); }
      else if (ne < 7 && gecmis.length) { const g = gecmis.pop()!; y = I.uygula(y, g.i, 'geri'); const kalan = new Set([...g.bekleyen, ...(g.i.kalici ?? []).flatMap(d => d.tablo === 'alimlar' && (d.deger as { ekler?: Record<string, unknown> }).ekler?.[BEKLER] === true ? [(d.deger as { replik: Kimlik }).replik] : [])]); ({ bosalan } = g); bekleyen = kalan; for (const e of gecmis) e.bekleyen = new Set([...e.bekleyen, ...[...kalan].filter(q => !g.bekleyen.has(q))]); }
      else if (o.alimlar.length) {
        if (!paketler.length || r() < 0.7) paketler.push(donus(o, 'Ayşe', r() < 0.5)); const m = r() < 0.7 ? paketler.at(-1)! : sec(r, paketler), plan = donusPlani(y, m), hepsi = plan.every(x => x.ne === 'ayni');
        for (const q of l) { const x = plan.find(e => e.q.id === q && e.yerlesen), imli = plan.some(e => e.q.id === q && y.alimlar.some(a => a.id === e.a.id && a.ekler?.[BEKLER] === true));
          if (imli) expect(bekleyen.has(q)).toBe(true);
          if (imli && !dolu.includes(q)) { konan++; expect(plan.some(e => e.q.id === q && (e.yerlesen || e.ne === 'kullan'))).toBe(true); }
          if (x && bosalan.has(q) && !imli) { silinen++; expect(hepsi && x.yerlesen!.paket === m.id).toBe(true); } }
        const s = birlestir(y, m); if (s.s.islem) { sakla(s.s.islem); const dolan = new Set(l.filter(q => I.replikKlipleri(s.p, q).some(k => !y.klipler.some(e => e.id === k.id)))); bekleyen = new Set([...bekleyen].filter(q => !dolan.has(q))); bosalan = new Set([...bosalan].filter(q => !dolan.has(q))); }
        y = s.p; expect(birlestir(y, m).s.islem).toBeNull(); expect(donusSayilari(y, m).yenidenKonacak).toBeUndefined();
      }
    }
    saglam(y);
  }
  expect(konan).toBeGreaterThan(20); expect(silinen).toBeGreaterThan(0);
}, 60_000);
test('d2: klibin yeri güncelleme anına göre ölçülür, elle kaydırma repliğin kaymasıyla karışmaz', () => {
  type Adim = ['klip' | 'replik', number];
  const kos = (...l: Adim[]): number[] => {
    let { y, o, q } = birlesik(0);
    for (const [ne, n] of l) if (ne === 'klip') o = yap(o, I.klipTasi(o, [klipOf(o, q.id)], n)); else { const r = bulR(y, q.id); y = yap(y, I.replikDegistir(y, q.id, { giris: r.giris + n, cikis: r.cikis + n })); o = guncelle(y, o); }
    return uzak(birlestir({ ...y, klipler: [], alimlar: [], belgeler: [], medya: [] }, donus(o, 'Ayşe')).p, q.id);
  };
  expect(kos(['klip', 14_400], ['replik', 24_000])).toEqual([14_400]); expect(kos(['klip', 2880], ['replik', 4800])).toEqual([2880]); expect(kos(['klip', 2880], ['replik', -4800])).toEqual([2880]);
  expect(kos(['replik', 4800], ['klip', 1440])).toEqual([1440]); expect(kos(['klip', 14_400], ['replik', 24_000], ['klip', 480])).toEqual([14_880]);
  expect(kos(['replik', 24_000], ['klip', 24_000], ['replik', 48_000])).toEqual([0]); expect(kos(['replik', 24_000], ['klip', 24_300], ['replik', 48_000], ['klip', 48_000])).toEqual([300]); expect(kos(['klip', 14_400], ['replik', 24_000], ['replik', 6000])).toEqual([14_400]);
});
test('d2: güncellemeden sonra Tekrarlar’dan yeniden seçilen kayıt ilk okunduğu yerden ölçülür', () => {
  let { y, o, q } = birlesik(0); o = yap(o, I.klipTasi(o, [klipOf(o, q.id)], -14_400));
  y = yap(y, I.replikDegistir(y, q.id, { giris: q.giris + 24_000, cikis: q.cikis + 24_000 })); o = guncelle(y, o); o = yap(o, I.klipSil(o, [klipOf(o, q.id)])); o = yap(o, I.alimSec(o, q.id, o.alimlar[0]!.id));
  expect(donus(o, 'Ayşe').alimlar[0]!.klipler[0]!.bas).toBe(0);
});
test('v1: numarası ve sürümü en büyük olan paket yeni kaydı, elle eklemeyi ve düzeltmeyi engellemez', () => {
  const y = yonetmen(3), EN = 1e9, dolu = <T extends GidisManifesti | DonusManifesti>(m: T): T => gecir({ ...m, replikler: m.replikler.map(r => ({ ...r, no: EN, surum: EN })) });
  const dene = (p: Proje): void => { const r = p.replikler[0]!; saglam(yap(p, I.replikEkle(p, { giris: 5, cikis: 900, metin: 'elle' }))); saglam(kaydet(p, null)); saglam(yap(p, I.replikDegistir(p, r.id, { metin: 'düzeltme' }))); saglam(yap(p, I.srtEkle(p, [{ no: 1, basMs: 50_000, sonMs: 51_000, metin: 'altyazı', konusan: null }]))); };
  const o = ac(dolu(gidis(y, 'Ayşe'))); dene(o);
  const g = gidis(y, 'Ayşe'); saglam(ac(dolu({ ...g, replikler: g.replikler.map(r => ({ ...r, metin: `${r.metin} x` })) }), o));
  dene(birlestir(y, dolu(donus(kaydet(ac(gidis(y, 'Ayşe')), null), 'Ayşe'))).p);
});
test('v2: 3.000 replik, 9.000 tekrar, 2 klip karesel sürmez; dolu projede önizleme ve üstüne koyma da', () => {
  const N = 3000, k = { id: yeni(), ad: 'Ayşe', renk: '#4C8DFF', tarif: '', oyuncu: null }, p0 = bosProje('büyük', 48000), y: Proje = { ...p0, karakterler: [...p0.karakterler, k], replikler: Array.from({ length: N }, (_, i) => ({ ...I.bosReplik(i + 1, k.id, i * 100_000, i * 100_000 + 90_000, `s${i}`) })) };
  const d = donus(kaydet(ac(gidis(y, 'Ayşe')), y.replikler[0]!.id), 'Ayşe'), a = d.alimlar[0]!, parca = [0, 1].map(j => ({ ...a.klipler[0]!, bas: j * 20_000, icerikBas: j * 20_000, uzunluk: 15_000 }));
  const paket = (ek: string): DonusManifesti => gecir({ ...d, id: yeni(), yazildi: simdi(), replikler: gidis(y, 'Ayşe').replikler, alimlar: Array.from({ length: 3 * N }, (_, i) => ({ ...a, id: yeni(), replik: y.replikler[i % N]!.id, kullanilan: i >= 2 * N, klipler: parca, dosya: { ...a.dosya, yol: `k/${i}.wav`, sha256: ozet(`${ek}${i}`) } })) });
  const olc = <T>(f: () => T): [T, number] => { const t = performance.now(), s = f(); return [s, performance.now() - t]; }, m = paket('a'), m2 = paket('b'), s1 = sesler(m), s2 = sesler(m2);
  const [s, t1] = olc(() => donusIslemi(y, m, s1)), z = I.uygula(y, s.islem!, 'ileri'), [n, t2] = olc(() => donusSayilari(z, m)), [u, t3] = olc(() => donusIslemi(z, m2, s2));
  expect(s).toMatchObject({ kullanilan: N, tekrar: 2 * N }); expect(n.ayni).toBe(3 * N); expect(u).toMatchObject({ kullanilan: N, tekrar: 2 * N });
  expect(z.klipler.length).toBe(2 * N); expect(z.klipler.slice(0, 2).map(x => [x.bas, x.uzunluk, x.kat])).toEqual([[0, 15_000, 0], [20_000, 15_000, 0]]);
  console.log(`9000 tekrar: ${Math.round(t1)}, önizleme ${Math.round(t2)}, üstüne ${Math.round(t3)} ms`);
  expect(t1).toBeLessThan(15_000); expect(t2).toBeLessThan(5000); expect(t3).toBeLessThan(30_000);
}, 120_000);
test('saati ileri bilgisayarın paketi sonrakileri kilitlemez, zamanı kırpılan aynı paket ikinci kez bir şey değiştirmez', () => {
  const y = yonetmen(3), ileri = gidis(y, 'Ayşe', '9999-12-31T00:00:00.000Z'), o = ac({ ...ileri, yazildi: simdi() });
  expect(gidisIslemi(o, { ...ileri, yazildi: simdi() }).islem).toBeNull();
  const y2 = yap(y, I.replikDegistir(y, y.replikler[0]!.id, { metin: 'yeni söz' })), g = gidis(y2, 'Ayşe');
  expect(dahaYenisiAcilmis(o, g)).toBe(false);
  expect(yap(o, gidisIslemi(o, g).islem).replikler[0]!.metin).toBe('yeni söz');
});
test('d1: ikisi de ileri tarihli paketlerde sıra korunur, saati düzelen bilgisayarın paketi kilitlenmez', () => {
  const kirp = <T extends GidisManifesti | DonusManifesti>(m: T, ileri: number): Hamli<T> => { const h: Hamli<T> = { ...m }; h.yazildi = simdi(); h.ham = new Date(saat + ileri).toISOString(); return h; };
  const y = yonetmen(3), q = y.replikler[0]!, y2 = yap(y, I.replikDegistir(y, q.id, { metin: 'yeni söz' })), p1 = gidis(y, 'Ayşe'), p2 = gidis(y2, 'Ayşe'), h2 = kirp(p2, 3_600_000), h1 = kirp(p1, 3_000_000), o = ac(h2);
  expect(dahaYenisiAcilmis(o, h1)).toBe(true); expect(dahaYenisiAcilmis(o, h2)).toBe(false); expect(gidisIslemi(o, kirp(p2, 3_500_000)).islem).toBeNull();
  const e = ac(h1); expect(dahaYenisiAcilmis(e, h2)).toBe(false); const duz = { ...p2, yazildi: simdi() }; expect(dahaYenisiAcilmis(e, duz)).toBe(false); const son = ac(duz, e); expect(son.ekler!['resona.paketHamZamani']).toBeUndefined(); expect(dahaYenisiAcilmis(son, { ...p1, yazildi: p1.yazildi })).toBe(true); saglam(o); saglam(son);
  let k = kaydet(ac(p1), q.id, 100); const d1 = donus(k, 'Ayşe'); k = kaydet(k, q.id, 200); const d2 = donus(k, 'Ayşe'), a = birlestir(y, kirp(d2, 3_600_000)).p, s = birlestir(a, kirp(d1, 3_000_000));
  expect(s.s).toMatchObject({ kullanilan: 0, tekrar: 1 }); expect(uzak(s.p, q.id)).toEqual([200]); saglam(s.p);
  expect(uzak(birlestir(birlestir(y, kirp(d1, 3_600_000)).p, { ...d2, yazildi: simdi() }).p, q.id)).toEqual([200]);
});
test('OS13 yalnız seçilen tekrarın paketi tekrar numarasını, adını ve içeriğini tam paketteki gibi verir', () => {
  let o = ac(gidis(yonetmen(12), 'Ayşe'));
  const l = metinliler(o, 'Ayşe');
  for (let i = 0; i < 3; i++) for (const q of l) o = kaydet(o, q.id, i * 40);
  o = { ...o, alimlar: o.alimlar.map((a, i) => i === 0 ? { ...a, copte: true } : a) };
  const id = yeni(), z = simdi(), hazirla = (hepsi: boolean, yalniz?: ReadonlySet<Kimlik>): ReturnType<typeof donusHazirla> => donusHazirla(o, { kisi: 'Ayşe', hepsi, ...(yalniz ? { yalniz } : {}) }, id, z), butun = hazirla(true).manifest, duyulan = hazirla(false).manifest;
  expect(butun.alimlar.length).toBe(11); expect(duyulan.alimlar.length).toBe(4);
  expect(new Set(butun.alimlar.map(a => /tekrar (\d)\.wav$/.exec(a.dosya.yol)![1]))).toEqual(new Set(['1', '2', '3']));
  for (const [hepsi, m] of [[true, butun], [false, duyulan]] as const) for (const a of m.alimlar) {
    const s = hazirla(hepsi, new Set([a.id]));
    expect(s.manifest.alimlar).toEqual([a]);
    expect(s.manifest.replikler).toEqual(m.replikler.filter(r => r.id === a.replik));
    expect(s.dosyalar.map(d => d.yol)).toEqual([a.dosya.yol]);
    gecir(s.manifest);
  }
  expect(hazirla(false, new Set([butun.alimlar.find(a => !a.kullanilan)!.id])).manifest.alimlar).toEqual([]);
  expect(hazirla(true, new Set()).manifest.alimlar).toEqual([]);
});
