import { expect, test } from 'vitest';
import type { Alim, Klip, Medya, Proje } from '../../src/ortak/proje.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { miksGoruntusu } from '../../src/cekirdek/miks.ts';
import { projeOku, projeYaz } from '../../src/cekirdek/sema.ts';
import type { SrtSatiri } from '../../src/cekirdek/srt.ts';
import { sesMedyasi, yeni } from './uretec.ts';

const SN = 48000;
const uygula = (p: Proje, i: Islem | null): Proje => { if (!i) throw new Error('işlem kurulamadı'); const s = I.uygula(p, i, 'ileri'); expect(I.uygula(I.uygula(s, i, 'geri'), i, 'ileri')).toEqual(s); return s; };
const satir = (no: number, bas: number, son: number, metin: string, konusan: string | null = 'Ayşe'): SrtSatiri => ({ no, basMs: Math.round(bas * 1000), sonMs: Math.round(son * 1000), metin, konusan });
const srt = (p: Proje, ...l: SrtSatiri[]): Proje => { const m = { ...sesMedyasi(1), tur: 'altyazi' as const, konum: { tur: 'proje' as const, yol: `medya/altyazi/${yeni()}.srt` } }; delete (m as { ses?: unknown }).ses; return uygula(p, I.srtEkle(p, l, m)); };
const kayitI = (p: Proje, replik: string | null, bas: number, boy: number, iz?: string | null): Islem => { const m = sesMedyasi(Math.round(boy * SN)), b = I.belgeKur(m); return I.alimYerlestir(p, { medya: m, belge: b, alim: I.alimKur(m, b), replik, konum: Math.round(bas * SN), ...(iz === undefined ? {} : { iz }) })!; };
const kaydet = (...a: Parameters<typeof kayitI>): Proje => uygula(a[0], kayitI(...a));
const klibi = (p: Proje, a: Alim): Klip => p.klipler.find(k => k.kaynak.tur === 'belge' && k.kaynak.belge === a.belge)!;
const dosyadan = (p: Proje): Proje => projeOku(projeYaz({ bicim: 'resona-proje', surum: [1, 0], gerekenler: [], nesil: 1, oncekiOzet: null, yazan: '', yazildi: '', proje: p }, []).bayt).dosya.proje;

test('B79: SRT\'siz kayıt tek adımda replik, iz ve klip açar; geri alınca yalnız tekrar kalır, yineleyince aynısı', () => {
  const p = bosProje('x', 48000), i = kayitI(p, null, 12, 5), s = uygula(p, i);
  expect(s.replikler).toHaveLength(1); expect(s.izler.map(z => z.ad)).toEqual(['Özgün ses', 'Ses 1']);
  expect(s.replikler[0]).toMatchObject({ giris: 12 * SN, cikis: 17 * SN, metin: '', durum: 'kaydedildi', no: 1 });
  expect(s.klipler[0]).toMatchObject({ iz: s.izler[1]!.id, bas: 12 * SN, uzunluk: 5 * SN, ad: 'Kayıt 1' });
  expect(s.alimlar[0]).toMatchObject({ replik: s.replikler[0]!.id, ankraj: 0 }); expect(I.replikAdi(s, s.replikler[0]!)).toBe('Kayıt 1'); expect(I.sahipsizAlimlar(s)).toEqual([]);
  const g = I.uygula(s, i, 'geri');
  expect([g.replikler, g.klipler, g.karakterler, g.izler]).toEqual([[], [], [], p.izler]); expect(g.alimlar[0]).toMatchObject({ replik: null, ankraj: 12 * SN }); expect(I.sahipsizAlimlar(g)).toHaveLength(1);
  const t = kaydet(s, null, 30, 2); expect(t.izler).toHaveLength(2); expect(t.klipler[1]).toMatchObject({ iz: s.izler[1]!.id, ad: 'Kayıt 2' });
  const y = kaydet(t, t.replikler[0]!.id, 12, 9); expect(y.replikler[0]).toMatchObject({ cikis: 21 * SN }); expect(y.klipler).toHaveLength(2); expect(y.alimlar).toHaveLength(3);
  expect(uygula(y, I.alimSec(y, y.replikler[0]!.id, y.alimlar[0]!.id)).replikler[0]).toMatchObject({ cikis: 17 * SN });
  expect(dosyadan(y)).toEqual(y);
});
test('B79: kayıt sürerken replik silinirse tekrar kaybolmaz; özgün ses izine kendiliğinden konmaz; SRT\'li projede imleçten kayıt son ize gider', () => {
  let p = srt(bosProje('x', 48000), satir(1, 1, 2, 'bir'), satir(2, 5, 6, 'iki', 'Ali'));
  const m = sesMedyasi(60 * SN); p = uygula(p, I.sesEkle(p, m, I.belgeKur(m), 'Özgün ses', 'kilavuz', 0));
  const s = kaydet(p, yeni(), 3, 1); expect(s.izler.at(-1)!.ad).toBe('Ses 1'); expect(s.replikler).toHaveLength(3); expect(s.alimlar[0]!.replik).toBe(s.replikler[1]!.id);
  const a = kaydet(kaydet(p, p.replikler[1]!.id, 5, 1), null, 20, 1); expect(a.izler.map(z => z.ad)).toEqual(['Özgün ses', 'Ali']); expect(a.replikler.at(-1)).toMatchObject({ no: 3, karakter: p.replikler[1]!.karakter, metin: '' });
  expect(I.kayitIzi(p, p.replikler[0]!.id)).toMatchObject({ yeni: true, iz: { ad: 'Ayşe' } }); expect(I.kayitIzi(p, null)).toMatchObject({ yeni: true, iz: { ad: 'Ses 1' } });
});
test('B79: sonradan yazılan kişi adı karakteri ve izini adlandırır; var olan ada geçer', () => {
  let p = kaydet(kaydet(bosProje('x', 48000), null, 1, 1), null, 5, 1);
  const [a, b] = p.replikler as [Proje['replikler'][0], Proje['replikler'][0]];
  p = uygula(p, I.replikKisi(p, a.id, 'Ayşe')); expect(p.karakterler.map(k => k.ad)).toEqual(['Ses 1', 'Ayşe']);
  p = uygula(p, I.replikKisi(p, b.id, 'Ali')); expect(p.karakterler.map(k => k.ad)).toEqual(['Ali', 'Ayşe']); expect(p.izler[1]!.ad).toBe('Ali');
  p = uygula(p, I.replikKisi(p, b.id, 'ayşe')); expect(p.replikler[1]!.karakter).toBe(p.replikler[0]!.karakter); expect(I.replikKisi(p, b.id, ' ')).toBeNull();
  expect(I.kayitIzi(p, a.id)).toMatchObject({ yeni: false, iz: { ad: 'Ali' } });
});
test('B81: iz verilince kayıt hep oraya gider, replik aynı kalır; altta kalan silinmez ve söylenir', () => {
  let p = srt(bosProje('x', 48000), satir(1, 1, 2, 'bir'), satir(2, 30, 31, 'iki'));
  p = uygula(p, I.izEkle(p, 'İz 7')); const iz = p.izler.at(-1)!.id, r = p.replikler[0]!;
  const s = kaydet(p, r.id, 1, 1, iz); expect(s.klipler[0]!.iz).toBe(iz); expect(s.izler).toHaveLength(2); expect(s.replikler[0]).toMatchObject({ metin: 'bir', karakter: r.karakter });
  const i = kayitI(s, null, 0, 10, iz), t = uygula(s, i); expect(t.klipler).toHaveLength(2); expect(t.klipler[1]!.kat).toBeGreaterThan(t.klipler[0]!.kat);
  expect(I.ortulenler(t, t.klipler[1]!)).toEqual([t.klipler[0]]); expect(I.ortulenler(t, t.klipler[0]!)).toEqual([]);
  expect(I.kayitUyarilari(p, kayitI(p, r.id, 1, 1, iz))).toEqual([]);
  const u = kaydet(kaydet(s, s.replikler[1]!.id, 30, 1), r.id, 1, 1), g = uygula(u, I.alimSec(u, r.id, u.alimlar[0]!.id)); expect(klibi(u, u.alimlar[2]!).iz).toBe(klibi(u, u.alimlar[1]!).iz); expect(klibi(u, u.alimlar[2]!).iz).not.toBe(iz); expect(klibi(g, g.alimlar[0]!).iz).toBe(iz);
  const v = uygula(u, I.izSil(u, iz)), w = uygula(v, I.alimSec(v, r.id, v.alimlar[0]!.id)); expect(klibi(w, w.alimlar[0]!).iz).toBe(klibi(u, u.alimlar[1]!).iz);
});
test('özgün ses izi istense de kayıt oraya gitmez: kişinin kendi izine, serbest kayıtta yeni ize gider', () => {
  const p0 = srt(bosProje('x', 48000), satir(1, 1, 2, 'bir')), ozgun = I.izEkle(p0, 'Özgün ses')!, q = uygula(p0, ozgun), id = q.izler.at(-1)!.id, p: Proje = { ...q, izler: q.izler.map(z => z.id === id ? { ...z, rol: 'kilavuz' as const } : z) }, r = p.replikler[0]!;
  expect(I.kayitIzi(p, r.id, id).iz.id).not.toBe(id); expect(I.kayitIzi(p, null, id).iz.id).not.toBe(id);
  for (const replik of [r.id, null]) { const s = kaydet(p, replik, 1, 1, id); expect(s.klipler[0]!.iz).not.toBe(id); expect(s.izler.find(z => z.id === s.klipler[0]!.iz)!.rol).not.toBe('kilavuz'); }
});
test('B80: klip yeni ize tek adımda taşınır; grup iz farkını korur', () => {
  let p = kaydet(kaydet(bosProje('x', 48000), null, 1, 1), null, 5, 1); p = uygula(p, I.izEkle(p, 'İz 4'));
  const [a, b] = p.klipler.map(k => k.id) as [string, string], i = I.klipTasiYeniIze(p, [a], 100)!, s = uygula(p, i);
  expect(s.izler).toHaveLength(4); expect(s.izler[3]!.ad).toBe('İz 5'); expect(s.klipler[0]).toMatchObject({ iz: s.izler[3]!.id, bas: SN + 100 }); expect(s.klipler[1]).toEqual(p.klipler[1]);
  expect(I.uygula(s, i, 'geri')).toEqual(p); expect(I.klipTasiYeniIze(p, [a], 0)).not.toBeNull(); expect(I.klipTasiYeniIze(p, [a], -1e9)!.ileri.length).toBeGreaterThan(1);
  expect(I.klipTasiYeniIze(p, [yeni()], 0)).toBeNull(); expect(I.klipTasiYeniIze(p, [a], NaN)).toBeNull();
  const c = uygula(p, I.klipTasi(p, [b], 0, p.izler[2]!.id)), d = uygula(c, I.klipTasiYeniIze(c, [b, a], 0)); expect(d.izler).toHaveLength(4); expect(d.klipler.map(k => d.izler.findIndex(z => z.id === k.iz))).toEqual([2, 3]);
  const e = uygula(c, I.klipTasiYeniIze(c, [a, b], 0)); expect(e.izler).toHaveLength(5); expect(e.klipler.map(k => e.izler.findIndex(z => z.id === k.iz))).toEqual([3, 4]);
  expect(I.klipTasiYeniIze({ ...p, klipler: [{ ...p.klipler[0]!, kilit: 'tam' }] }, [a], 0)).toBeNull();
});
test('yeni ize çıkan kayıt karakterinin adını alır; ad doluysa numaralanır, karışıksa ve metinsizse iz numarası', () => {
  let p = srt(bosProje('x', 48000), satir(1, 1, 2, 'bir'), satir(2, 5, 6, 'iki', 'Ali'), satir(3, 9, 10, 'üç')); for (const r of p.replikler.map(x => x.id)) p = kaydet(p, r, p.replikler.find(x => x.id === r)!.giris / SN, 1);
  const [a, b, c] = p.klipler.map(k => k.id) as [string, string, string], cik = (q: Proje, ...ids: string[]): Proje => uygula(q, I.klipTasiYeniIze(q, ids, 0));
  expect(p.izler.map(z => z.ad)).toEqual(['Özgün ses', 'Ayşe', 'Ali']);
  const s = cik(p, a); expect(s.izler.at(-1)!.ad).toBe('Ayşe 2'); expect(cik(s, c).izler.at(-1)!.ad).toBe('Ayşe 3'); expect(cik(s, b).izler.at(-1)!.ad).toBe('Ali 2');
  const adsiz = { ...p, izler: p.izler.map(z => ({ ...z, ad: z.ad === 'Ali' ? 'Kötü adam' : z.ad })) }; expect(cik(adsiz, b).izler.at(-1)).toMatchObject({ ad: 'Ali', karakter: null });
  const ayni = uygula(p, I.klipTasi(p, [b], 0, p.izler[1]!.id)); expect(cik(ayni, a, b).izler.at(-1)!.ad).toBe('İz 4');
});
test('g4: kişinin izi yokken yeni ize çıkan kayıt kişiye bağlanır, sonraki kaydı aynı ize gider', () => {
  let p = srt(bosProje('x', 48000), satir(1, 1, 2, 'bir'), satir(2, 5, 6, 'iki')); const [r1, r2] = p.replikler.map(r => r.id) as [string, string], k = p.karakterler.find(x => x.ad === 'Ayşe')!;
  p = uygula(p, I.izEkle(p, 'Muzik')); const muzik = p.izler.at(-1)!.id, m = sesMedyasi(SN), b = I.belgeKur(m);
  p = uygula(p, I.alimYerlestir(p, { medya: m, belge: b, alim: I.alimKur(m, b), replik: r1, konum: SN, iz: muzik })); p = uygula(p, I.klipTasiYeniIze(p, [p.klipler[0]!.id], 0));
  expect(p.izler.at(-1)).toMatchObject({ ad: 'Ayşe', karakter: k.id, renk: k.renk });
  const n = p.izler.length; p = kaydet(p, r2, 5, 1); expect(p.izler).toHaveLength(n); expect(new Set(p.klipler.map(x => x.iz))).toEqual(new Set([p.izler.at(-1)!.id]));
});
test('B01, B34: öteki tekrara geçip dönünce kırpma, bölme, yer ve düzey aynen gelir; yeniden kaydetmek de saklar', () => {
  let p = srt(bosProje('x', 48000), satir(1, 2, 4, 'bir')); const r = p.replikler[0]!.id;
  p = kaydet(p, r, 2, 3); const ilk = p.klipler[0]!.id;
  p = uygula(p, I.klipKirp(p, ilk, 'bas', 2.5 * SN)); p = uygula(p, I.klipBol(p, [ilk], 3 * SN)); p = uygula(p, I.klipSil(p, [ilk]));
  const kalan = p.klipler[0]!.id; p = uygula(p, I.klipTasi(p, [kalan], 700)); p = uygula(p, I.klipKazanc(p, [kalan], -4)); p = uygula(p, I.klipFade(p, kalan, 'cikis', 480));
  const duzenli = p.klipler;
  p = dosyadan(kaydet(p, r, 2, 3)); expect(p.klipler).toHaveLength(1);
  const g = uygula(p, I.alimSec(p, r, p.alimlar[0]!.id)); expect(g.klipler).toEqual(duzenli); expect(g.alimlar[0]).not.toHaveProperty('sonKlipler'); expect(g.alimlar[1]!.sonKlipler).toHaveLength(1);
  const h = uygula(g, I.alimSec(g, r, g.alimlar[1]!.id)); expect(h.klipler).toEqual(p.klipler);
  const t = uygula(g, I.klipSil(g, g.klipler.map(k => k.id))); expect(uygula(t, I.alimSec(t, r, t.alimlar[0]!.id)).klipler[0]).toMatchObject({ bas: 2 * SN, uzunluk: 3 * SN, kazanc: 0 });
});
test('B01, B19: dinleme projesi tekrarı bütün boyuyla çalar, projeye dokunmaz, susturulmuş izde de duyulur', () => {
  let p = srt(bosProje('x', 48000), satir(1, 2, 3, 'bir')); const r = p.replikler[0]!.id;
  p = kaydet(kaydet(p, r, 2, 8), r, 2, 1); p = uygula(p, I.izEkle(p, 'Öteki'));
  p = uygula(p, I.izDegistir(p, p.izler[1]!.id, { sustur: true }, 's')); p = uygula(p, I.izDegistir(p, p.izler[2]!.id, { solo: true }, 's'));
  const once = JSON.stringify(p), d = I.alimDinleme(p, p.alimlar[0]!.id)!; expect(JSON.stringify(p)).toBe(once);
  expect(d).toMatchObject({ bas: 2 * SN, son: 10 * SN });
  const m = miksGoruntusu(d.proje, 1, () => 'x'); expect(m.klipler).toHaveLength(1); expect(m.klipler[0]).toMatchObject({ kaynak: p.alimlar[0]!.hamMedya, bas: 2 * SN, uzunluk: 8 * SN }); expect(m.izler[m.klipler[0]!.iz]).toMatchObject({ sustur: false, solo: true });
  expect(I.alimDinleme(p, yeni())).toBeNull();
});
test('B04, B09: yeniden kayıt sonraki repliğin klibini örtmez, söylenir, sonu çekince açılır', () => {
  let p = srt(bosProje('x', 48000), satir(1, 2, 3, 'bir'), satir(2, 3.6, 5, 'iki')); const [r1, r2] = p.replikler.map(r => r.id) as [string, string];
  p = kaydet(kaydet(p, r1, 2, 1), r2, 3.356, 2); const sonraki = p.klipler[1]!;
  const i = kayitI(p, r1, 1.5, 2.616), s = uygula(p, i), k = klibi(s, s.alimlar[2]!);
  expect(k.bas + k.uzunluk).toBe(sonraki.bas); expect(s.klipler).toContainEqual(sonraki); expect(s.alimlar[2]!.dosyaBoy).toBe(Math.round(2.616 * SN));
  expect(I.kayitUyarilari(p, i)).toEqual([expect.stringMatching(/^1 · Ayşe, .*0,8 sn erken bitirildi/)]);
  expect(uygula(s, I.klipKirp(s, k.id, 'son', 1e9)).klipler.find(x => x.id === k.id)!.uzunluk).toBe(Math.round(2.616 * SN));
  const t = kaydet(s, r1, 2, 1), u = uygula(t, I.alimSec(t, r1, t.alimlar[2]!.id)); expect(klibi(u, u.alimlar[2]!)).toEqual(k);
  const b = uygula(p, I.izEkle(p, 'b')), c = uygula(b, I.klipTasi(b, [sonraki.id], 0, b.izler.at(-1)!.id)); expect(kaydet(c, r1, 1.5, 2.616).klipler.at(-1)!.uzunluk).toBe(Math.round(2.616 * SN));
  let q = srt(bosProje('x', 48000), satir(1, 2, 3, 'bir'), satir(2, 3.2, 5, 'iki')); q = kaydet(q, q.replikler[1]!.id, 2.7, 3); const j = kayitI(q, q.replikler[0]!.id, 2, 3), w = uygula(q, j).klipler.at(-1)!; expect(w.bas + w.uzunluk).toBe(3 * SN); expect(I.kayitUyarilari(q, j)).toHaveLength(1);
});
test('önceki repliğin kuyruğu eski kayıt sayılmaz; üst üste konuşma ve serbest kayıt sayılır', () => {
  let p = srt(bosProje('x', 48000), satir(1, 2, 4, 'bir'), satir(2, 4.2, 6, 'iki')); const [r1, r2] = p.replikler.map(r => r.id) as [string, string];
  p = kaydet(kaydet(p, r1, 1.5, 3.3), r2, 4.2, 2); const [a, b] = p.klipler as [Klip, Klip];
  expect(I.ortulenler(p, b)).toEqual([a]); expect(I.altindakiEskiler(p, b)).toEqual([]);
  let q = srt(bosProje('x', 48000), satir(1, 2, 4, 'bir'), satir(2, 3.5, 6, 'iki')); q = kaydet(kaydet(q, q.replikler[0]!.id, 1.5, 3.3), q.replikler[1]!.id, 3.5, 2); expect(I.altindakiEskiler(q, q.klipler[1]!)).toEqual([q.klipler[0]]); expect(I.binenReplikler(q, q.klipler[1]!)).toEqual([q.replikler[0]]); expect(I.binenReplikler(p, b)).toEqual([]);
  const s = kaydet(kaydet(bosProje('x', 48000), null, 1, 4), null, 3, 4); expect(I.altindakiEskiler(s, s.klipler[1]!)).toEqual([s.klipler[0]]); expect(I.binenReplikler(s, s.klipler[1]!)).toEqual([]);
});
test('B28, B38, B62: SRT geri alınınca tekrar sahipsiz görünür, yeri bilinir, yeni repliğe bağlanır', () => {
  const p0 = bosProje('x', 48000), l = [satir(1, 2, 3, 'bir'), satir(2, 10, 11, 'iki')], is = I.srtEkle(p0, l)!, p1 = I.uygula(p0, is, 'ileri'), ik = kayitI(p1, p1.replikler[0]!.id, 1.5, 2), p2 = I.uygula(p1, ik, 'ileri');
  const g = dosyadan(I.uygula(I.uygula(p2, ik, 'geri'), is, 'geri')); expect(g.replikler).toHaveLength(0);
  const [a] = I.sahipsizAlimlar(g); expect(I.alimKonumu(g, a!)).toBe(1.5 * SN); expect(I.alimDinleme(g, a!.id)).toMatchObject({ bas: 1.5 * SN, son: 3.5 * SN });
  expect(I.sahipsizAlimlar(I.uygula(I.uygula(g, is, 'ileri'), ik, 'ileri'))).toEqual([]);
  const s = uygula(g, I.srtEkle(g, l)), b = uygula(s, I.alimBagla(s, a!.id, s.replikler[0]!.id)); expect(I.sahipsizAlimlar(b)).toEqual([]); expect(b.klipler[0]).toMatchObject({ bas: 1.5 * SN, uzunluk: 2 * SN }); expect(b.replikler[0]!.durum).toBe('secildi');
  const u = uygula(s, I.alimBagla(s, a!.id, s.replikler[1]!.id)); expect(u.klipler[0]!.bas).toBe(9.5 * SN);
  const dolu = kaydet(s, s.replikler[0]!.id, 2, 1), v = uygula(dolu, I.alimBagla(dolu, a!.id, s.replikler[0]!.id)); expect(v.klipler).toEqual(dolu.klipler); expect(v.alimlar.filter(x => x.replik === s.replikler[0]!.id)).toHaveLength(2);
  expect(I.alimBagla(b, a!.id, s.replikler[1]!.id)).toBeNull();
  const x = kaydet(kaydet(s, s.replikler[0]!.id, 2, 1), s.replikler[1]!.id, 10, 1), y = uygula(x, I.replikSil(x, [s.replikler[0]!.id])), z = uygula(y, I.alimBagla(y, y.alimlar[1]!.id, s.replikler[1]!.id)); expect(z.klipler).toHaveLength(1); expect(z.alimlar[1]!.sonKlipler).toHaveLength(1);
});
test('B22: aynı SRT yinelenmez; değişen satır repliği ve tekrarlarını korur; sayılar doğru', () => {
  const l = [satir(1, 1, 2, 'bir'), satir(2, 3, 4, 'Evet.'), satir(3, 5, 6, 'Çok uzun bir cümle söyledi', 'Ali'), satir(4, 7, 8, 'Evet.')];
  let p = srt(bosProje('x', 48000), ...l); p = kaydet(p, p.replikler[0]!.id, 1, 1); p = kaydet(p, p.replikler[2]!.id, 5, 1);
  expect(I.srtBirlestir(p, l)).toMatchObject({ islem: null, eklenen: 0, guncellenen: 0, atlanan: 4, ileti: 'Altyazı: 4 satır zaten vardı, atlandı.' });
  const s = I.srtBirlestir(p, [satir(1, 1, 2, 'BİRİNCİ'), satir(2, 3.5, 4.5, 'Evet.'), satir(3, 5.2, 6.1, 'Çok uzun bir cümle söylemişti', 'Ali'), satir(4, 7, 8, 'Evet.'), satir(5, 20, 21, 'yeni')]);
  expect(s).toMatchObject({ eklenen: 1, guncellenen: 3, atlanan: 1 }); expect(s.ileti).toBe('Altyazı: 1 satır eklendi, 3 satır güncellendi, 1 satır zaten vardı, atlandı. 1 kaydın sesi eski yerinde kaldı.');
  const t = uygula(p, s.islem); expect(t.replikler.map(r => [r.no, r.giris / SN, r.metin])).toEqual([[1, 1, 'BİRİNCİ'], [2, 3.5, 'Evet.'], [3, 5.2, 'Çok uzun bir cümle söylemişti'], [4, 7, 'Evet.'], [5, 20, 'yeni']]);
  expect(t.replikler.slice(0, 4).map(r => r.id)).toEqual(p.replikler.map(r => r.id)); expect(t.klipler).toEqual(p.klipler); expect(t.alimlar.map(x => I.alimKonumu(t, x))).toEqual(p.alimlar.map(x => I.alimKonumu(p, x))); expect(t.replikler[0]).toMatchObject({ durum: 'kaydedildi', surum: 2 });
  const k = I.srtBirlestir(p, l.map(x => ({ ...x, basMs: x.basMs + 30_000, sonMs: x.sonMs + 30_000 }))); expect(k).toMatchObject({ eklenen: 0, guncellenen: 4 }); expect(uygula(p, k.islem).replikler.map(r => [r.no, r.giris / SN])).toEqual([[1, 31], [2, 33], [3, 35], [4, 37]]);
  expect(I.srtBirlestir(p, [satir(1, 601, 602, 'Evet.'), satir(2, 603, 604, 'başka'), satir(3, 605, 606, 'söz')])).toMatchObject({ eklenen: 3, guncellenen: 0 });
  const o = uygula(p, I.srtBirlestir(p, [satir(1, 4.5, 5, 'bir')]).islem).replikler; expect(o.map(r => r.no)).toEqual([2, 1, 3, 4]);
});
test('Y6: SRT kayınca klip de Dinle de eski yerde kalır; “Kayıtları da taşı” hepsini tek adımda taşır', () => {
  const l = [satir(1, 1, 2, 'bir'), satir(2, 10, 12, 'iki kişi geldi'), satir(3, 20, 21, 'üç')], kay = (sn: number) => l.map((x, i) => i === 1 ? { ...x, basMs: x.basMs + sn * 1000, sonMs: x.sonMs + sn * 1000 } : x);
  let p = srt(bosProje('x', 48000), ...l); const r = p.replikler[1]!.id; p = kaydet(p, p.replikler[0]!.id, 1, 1); p = kaydet(p, r, 9.5, 2); p = uygula(p, I.klipTasi(p, [p.klipler[1]!.id], 0.25 * SN)); p = kaydet(p, r, 10, 2);
  const dinle = (q: Proje): number[] => q.alimlar.map(a => I.alimDinleme(q, a.id)!.bas / SN), yer = (q: Proje): number[] => q.klipler.map(k => k.bas / SN);
  expect(I.kayitlariTasi(p)).toBeNull();
  const s = I.srtBirlestir(p, kay(3)), t = uygula(p, s.islem); expect(s).toMatchObject({ guncellenen: 1, kalanKayit: 1 }); expect(t.replikler[1]!.giris).toBe(13 * SN); expect(yer(t)).toEqual([1, 10]); expect(dinle(t)).toEqual([1, 9.5, 10]);
  expect(yer(uygula(t, I.alimSec(t, r, t.alimlar[1]!.id)))).toEqual([1, 9.75]);
  expect(I.srtBirlestir(t, kay(3))).toMatchObject({ islem: null, atlanan: 3, kalanKayit: 1, ileti: 'Altyazı: 3 satır zaten vardı, atlandı. 1 kaydın sesi eski yerinde kaldı.' });
  const i = I.kayitlariTasi(t)!, u = uygula(t, i); expect(yer(u)).toEqual([1, 13]); expect(dinle(u)).toEqual([1, 12.5, 13]); expect(yer(uygula(u, I.alimSec(u, r, u.alimlar[1]!.id)))).toEqual([1, 12.75]); expect(u.replikler[1]!.comp).toEqual(p.replikler[1]!.comp);
  expect(I.kayitlariTasi(u)).toBeNull(); expect(I.srtBirlestir(u, kay(3)).kalanKayit).toBe(0); expect(I.uygula(u, i, 'geri')).toEqual(t); expect(I.uygula(t, s.islem!, 'geri')).toEqual(p); expect(dosyadan(u)).toEqual(u);
  const y = kaydet(t, r, 13, 1), v = uygula(y, I.kayitlariTasi(y)); expect(dinle(v)).toEqual([1, 12.5, 13, 13]); expect(yer(v)).toEqual([1, 13]);
  const iki = uygula(t, I.srtBirlestir(t, kay(5)).islem); expect(dinle(iki)).toEqual([1, 9.5, 10]); expect(yer(uygula(iki, I.kayitlariTasi(iki)))).toEqual([1, 15]);
  const geri = I.srtBirlestir(t, l), g = uygula(t, geri.islem); expect(geri.kalanKayit).toBe(0); expect(I.kayitlariTasi(g)).toBeNull(); expect(dinle(g)).toEqual([1, 9.5, 10]);
  let b = srt(bosProje('x', 48000), satir(1, 2, 4, 'erken')); b = kaydet(b, b.replikler[0]!.id, 1.5, 2); b = uygula(b, I.srtBirlestir(b, [satir(1, 0.2, 2.2, 'erken')]).islem); b = uygula(b, I.kayitlariTasi(b)); expect(b.klipler[0]).toMatchObject({ bas: 0, icerikBas: 0.3 * SN, uzunluk: 1.7 * SN }); expect(I.alimKonumu(b, b.alimlar[0]!)).toBe(-0.3 * SN);
});
test('B22: programda düzeltilen metin, aynı dosya yeniden eklenince ezilmez; metinsiz kayıt SRT ile karışmaz', () => {
  const l = [satir(1, 1, 2, 'bir')]; let p = srt(bosProje('x', 48000), ...l); p = kaydet(p, null, 1, 1);
  const r = p.replikler.find(x => x.metin)!; p = uygula(p, I.replikDegistir(p, r.id, { metin: 'elle' })); p = uygula(p, I.replikDegistir(p, r.id, { metin: 'elle 2' }));
  expect(I.srtBirlestir(p, l)).toMatchObject({ islem: null, atlanan: 1 });
  const s = uygula(p, I.srtBirlestir(p, [satir(1, 1, 2, 'dosyada da değişti')]).islem); expect(s.replikler.map(x => x.metin).sort()).toEqual(['', 'dosyada da değişti']); expect(s.replikler.find(x => x.metin)).not.toHaveProperty('ekler');
});
test('SRT kayınca elle düzeltilen metin ve kişi durur; satır SRT’de gerçekten değişince ezilir ve söylenir', () => {
  const l = [satir(1, 1, 2, 'Geldin demek.'), satir(2, 3, 4, 'Yol uzundu.', 'Ali'), satir(3, 5, 6, 'Otur, çay koyayım.'), satir(4, 7, 8, 'Olur.', 'Can')], kay = (ms: number, ...d: (Partial<SrtSatiri> | null)[]): SrtSatiri[] => l.map((x, i) => ({ ...x, basMs: x.basMs + ms, sonMs: x.sonMs + ms, ...d[i] }));
  let p = srt(bosProje('x', 48000), ...l); const [r1, r2, r3, r4] = p.replikler.map(r => r.id) as [string, string, string, string], ad = (q: Proje): string[] => q.replikler.map(r => q.karakterler.find(k => k.id === r.karakter)!.ad), metin = (q: Proje): string[] => q.replikler.map(r => r.metin);
  p = uygula(p, I.replikDegistir(p, r1, { metin: 'Demek sonunda geldin!' })); p = uygula(p, I.replikDegistir(p, r3, { metin: 'Otur şöyle.' })); p = uygula(p, I.replikKisi(p, r2, 'Ayşe')); p = uygula(p, I.replikKisi(p, r4, 'Cansu')); p = uygula(p, I.replikKisi(p, r3, 'Zeynep')); p = dosyadan(p);
  const adlar = ['Ayşe', 'Ayşe', 'Zeynep', 'Cansu']; expect(ad(p)).toEqual(adlar);
  let q = p; for (const ms of [400, 900, 0]) { const s = I.srtBirlestir(q, kay(ms)); expect(s).toMatchObject({ guncellenen: 4, ezilen: 0, ileti: 'Altyazı: 4 satır güncellendi.' }); q = uygula(q, s.islem); expect(metin(q)).toEqual(['Demek sonunda geldin!', 'Yol uzundu.', 'Otur şöyle.', 'Olur.']); expect(ad(q)).toEqual(adlar); expect(q.replikler[0]!.giris).toBe(SN + ms * 48); expect(q.karakterler).toHaveLength(p.karakterler.length); }
  const s = I.srtBirlestir(q, kay(300, { metin: 'Geldin demek!' }, { konusan: 'Murat' }, null, { metin: 'Olur mu.' })), t = uygula(q, s.islem); expect(s).toMatchObject({ ezilen: 2, ileti: 'Altyazı: 4 satır güncellendi. Elle düzelttiğin 2 satırın yerine altyazıdaki yazıldı.' });
  expect(metin(t)).toEqual(['Geldin demek!', 'Yol uzundu.', 'Otur şöyle.', 'Olur mu.']); expect(ad(t)).toEqual(['Ayşe', 'Murat', 'Zeynep', 'Cansu']);
  expect(I.srtBirlestir(t, kay(100, { metin: 'Geldin demek ha!' }, { konusan: 'Ali' })).ezilen).toBe(0); expect(I.srtBirlestir(q, kay(300, { metin: 'Demek sonunda geldin!' }, { konusan: 'Ayşe' })).ezilen).toBe(0);
  const kimsesiz = I.srtBirlestir(q, kay(200).map(x => ({ ...x, konusan: null }))); expect(kimsesiz.ezilen).toBe(0); expect(ad(uygula(q, kimsesiz.islem))).toEqual(adlar);
});
test('B22: 10.000 satırlık altyazı yeniden ve kayık eklenince de hızlı', () => {
  const l = Array.from({ length: 10_000 }, (_, i) => satir(i + 1, i, i + 0.9, `söz ${i % 50} ${i}`)), p = srt(bosProje('x', 48000), ...l), t = performance.now();
  expect(I.srtBirlestir(p, l)).toMatchObject({ atlanan: 10_000 }); expect(I.srtBirlestir(p, l.map(x => ({ ...x, basMs: x.basMs + 40, sonMs: x.sonMs + 40 })))).toMatchObject({ guncellenen: 10_000 });
  expect(I.srtBirlestir(p, l.map(x => ({ ...x, basMs: x.basMs + 40, sonMs: x.sonMs + 40, metin: 'Evet.' })))).toMatchObject({ islem: null, eklenen: 0, ileti: expect.stringContaining('en çok 10.000') });
  expect(performance.now() - t).toBeLessThan(8000);
});
test('B17: aralık doluysa ses yeni ize konur, ikisi de duyulur; boş alana bırakılan hep yeni iz açar', () => {
  const ekle = (p: Proje, konum: number, yeniIz?: boolean): Proje => { const m = sesMedyasi(SN); return uygula(p, I.sesEkle(p, m, I.belgeKur(m), 'efekt', 'diger', konum, yeniIz)); };
  let p = ekle(ekle(bosProje('x', 48000), 0), 0); expect(p.izler.map(z => z.ad)).toEqual(['Özgün ses', 'efekt', 'efekt 2']); expect(new Set(p.klipler.map(k => k.iz)).size).toBe(2);
  p = ekle(p, 10 * SN); expect(p.izler).toHaveLength(3); expect(p.klipler[2]!.iz).toBe(p.izler[1]!.id);
  p = ekle(p, 20 * SN, true); expect(p.izler.at(-1)!.ad).toBe('efekt 3');
});
test('B26: videonun sesinin kayması ölçülür, taşıyınca düzelir', () => {
  const v = { ...sesMedyasi(1), tur: 'video' as const, video: { en: 1, boy: 1, hiz: null, kareSayisi: 1 } }; delete (v as { ses?: unknown }).ses;
  let p = bosProje('x', 48000); p = uygula(p, I.videoEkle(p, v, 60 * SN)); const m = { ...sesMedyasi(60 * SN), uretim: { islem: 'sesAc', kaynaklar: [v.id], param: {} } };
  p = uygula(p, I.sesEkle(p, m, I.belgeKur(m), 'Özgün ses', 'kilavuz', 0)); const k = p.klipler[0]!; expect(I.videodanKayma(p, k)).toBe(0);
  p = uygula(p, I.klipKirp(p, k.id, 'bas', SN)); expect(I.videodanKayma(p, p.klipler[0]!)).toBe(0); p = uygula(p, I.klipTasi(p, [k.id], 5 * SN)); expect(I.videodanKayma(p, p.klipler[0]!)).toBe(5 * SN);
  expect(I.videodanKayma(kaydet(p, null, 1, 1), kaydet(p, null, 1, 1).klipler.at(-1)!)).toBeNull();
});
test('B26: ses dosyada videodan sonra başlıyorsa bu kayma sayılmaz', () => {
  const v = { ...sesMedyasi(1), tur: 'video' as const, video: { en: 1, boy: 1, hiz: null, kareSayisi: 1 } }; delete (v as { ses?: unknown }).ses;
  let p = bosProje('x', 48000); p = uygula(p, I.videoEkle(p, v, 60 * SN)); const m = { ...sesMedyasi(59 * SN), uretim: { islem: 'sesAc', kaynaklar: [v.id], param: { bas: 1024 } } };
  p = uygula(p, I.sesEkle(p, m, I.belgeKur(m), 'Özgün ses', 'kilavuz', 1024)); expect(I.videodanKayma(p, p.klipler[0]!)).toBe(0);
  p = uygula(p, I.klipTasi(p, [p.klipler[0]!.id], SN)); expect(I.videodanKayma(p, p.klipler[0]!)).toBe(SN); expect(dosyadan(p)).toEqual(p);
});
test('B84: aynı replik dört kez alınır; dördü de durur, istenen geri gelir, istenen kendi izine ayrılır', () => {
  let p = srt(bosProje('x', 48000), satir(1, 5, 7, 'bir'), satir(2, 20, 21, 'iki')); const r = p.replikler[0]!.id;
  for (let i = 0; i < 4; i++) p = kaydet(p, r, 5, 2 + i / 10);
  expect(p.alimlar).toHaveLength(4); expect(p.klipler).toHaveLength(1); expect(p.medya.filter(m => m.tur === 'kayit' || m.ses).length).toBeGreaterThanOrEqual(4);
  for (const a of p.alimlar) { const s = p.klipler[0]!.kaynak.tur === 'belge' && p.klipler[0]!.kaynak.belge === a.belge ? p : uygula(p, I.alimSec(p, r, a.id)); expect(klibi(s, a)).toMatchObject({ bas: 5 * SN }); expect(I.alimGorunumu(p, a)).toMatchObject({ bas: 5 * SN, uzunluk: klibi(s, a).uzunluk }); }
  const [a1, a2, a3, a4] = p.alimlar as [Alim, Alim, Alim, Alim], i = I.alimiAyir(p, a3.id)!, s = uygula(p, i);
  expect(s.izler).toHaveLength(p.izler.length + 1); expect(klibi(s, a3)).toMatchObject({ bas: 5 * SN, iz: s.izler.at(-1)!.id }); expect(I.ayriKlip(klibi(s, a3))).toBe(true); expect(klibi(s, a4)).toEqual(klibi(p, a4));
  expect(dosyadan(s)).toEqual(s);
  const t = kaydet(s, r, 5, 3); expect(klibi(t, a3)).toEqual(klibi(s, a3)); expect(I.replikKlipleri(t, r)).toHaveLength(1); expect(t.klipler).toHaveLength(2);
  const u = uygula(t, I.alimSec(t, r, a1.id)); expect(klibi(u, a3)).toEqual(klibi(s, a3)); expect(klibi(u, a1)).toBeTruthy(); expect(klibi(u, a2)).toBeUndefined();
  expect(I.alimiAyir(p, yeni())).toBeNull();
});
test('B84: kesilip düzenlenmiş eski tekrar ayrılınca düzenlemesiyle gelir', () => {
  let p = srt(bosProje('x', 48000), satir(1, 5, 9, 'bir')); const r = p.replikler[0]!.id;
  p = kaydet(p, r, 5, 4); const a = p.alimlar[0]!; p = uygula(p, I.klipBol(p, [p.klipler[0]!.id], 7 * SN)); p = uygula(p, I.klipSil(p, [p.klipler.find(k => k.bas === 7 * SN)!.id]));
  p = kaydet(p, r, 5, 4); const s = uygula(p, I.alimiAyir(p, a.id)); const l = s.klipler.filter(I.ayriKlip); expect(l).toHaveLength(1); expect(l[0]).toMatchObject({ bas: 5 * SN, uzunluk: 2 * SN });
});

test('Y11: özgün ses kayıtların izine taşınınca yalnız kendi klibi susar, düzeyi yalnız onunki değişir', () => {
  const v: Medya = { id: yeni(), ad: 'f.mp4', konum: { tur: 'proje', yol: 'medya/video/f.mp4' }, boy: 1, sha256: null, tur: 'video' }, m = { ...sesMedyasi(30 * SN), uretim: { islem: 'sesAc', kaynaklar: [v.id], param: {} } };
  let p = bosProje('x', SN); p = uygula(p, I.videoEkle(p, v, 30 * SN)); p = uygula(p, I.sesEkle(p, m, I.belgeKur(m), 'Özgün ses', 'kilavuz', 0)); const oz = p.klipler[0]!.id; p = kaydet(p, null, 3, 2);
  const a = p.alimlar[0]!, iz = klibi(p, a).iz, bul = (q: Proje): Klip => q.klipler.find(k => k.id === oz)!;
  { const s = uygula(p, I.ozgunDegistir(p, { sustur: true }, 'Sustur')); expect(s.izler.filter(z => z.sustur).map(z => z.id)).toEqual([bul(p).iz]); expect(bul(s).sustur).toBe(bul(p).sustur); }
  p = uygula(p, I.klipTasi(p, [oz], 0, iz)); expect(I.ozgunSes(p)).toMatchObject({ acik: true, izler: [] });
  const s = uygula(p, I.ozgunDegistir(p, { sustur: true }, 'Sustur')), d = uygula(p, I.ozgunDegistir(p, { kazanc: -6 }, 'Düzey'));
  for (const q of [s, d]) { expect(q.izler).toEqual(p.izler); expect(klibi(q, a)).toEqual(klibi(p, a)); }
  expect(bul(s).sustur).toBe(true); expect(I.ozgunSes(s)!.acik).toBe(false); expect(bul(d).kazanc).toBe(-6); expect(I.ozgunSes(uygula(s, I.ozgunDegistir(s, { sustur: false }, 'Aç')))!.acik).toBe(true);
});
test('kaymış kayıt projeden de bilinir; elle yerine çekilen yeniden taşınmaz', () => {
  const l = [satir(1, 1, 2, 'bir'), satir(2, 10, 12, 'iki kişi geldi')], kay = l.map(x => ({ ...x, basMs: x.basMs + 600, sonMs: x.sonMs + 600 })); let p = srt(bosProje('x', 48000), ...l); const [r1, r2] = p.replikler.map(r => r.id) as [string, string];
  p = kaydet(kaydet(p, r1, 0.5, 1), r2, 9.5, 2); expect(I.yerindeKalanlar(p).size).toBe(0);
  const t = dosyadan(uygula(p, I.srtBirlestir(p, kay).islem)); expect(I.yerindeKalanlar(t).size).toBe(2);
  const e = uygula(t, I.klipTasi(t, [t.klipler[0]!.id], 0.6 * SN)), s = I.yerindeKalanlar(e); expect([...s]).toEqual([e.alimlar[1]!.id]);
  const u = uygula(e, I.kayitlariTasi(e, s)); expect(u.klipler.map(k => k.bas / SN)).toEqual([1.1, 10.1]); expect(I.yerindeKalanlar(u).size).toBe(0);
  const g = { ...t, alimlar: t.alimlar.map(a => ({ ...a, gecikme: 480 })), klipler: t.klipler.map(k => ({ ...k, icerikBas: k.icerikBas + 480 })) }; expect(I.yerindeKalanlar(g).size).toBe(2);
});
test('SRT kayınca dışarıdan eklenen ses söylenir; özgün ses, susturulmuş iz ve değişmeyen yer söylenmez', () => {
  const l = [satir(1, 1, 2, 'bir'), satir(2, 10, 12, 'iki kişi geldi')], kay = (x: SrtSatiri): SrtSatiri => ({ ...x, basMs: x.basMs + 600, sonMs: x.sonMs + 600 }), m = sesMedyasi(20 * SN);
  let p = srt(bosProje('x', 48000), ...l); expect(I.srtBirlestir(p, l.map(kay)).disSes).toBe(false);
  p = uygula(p, I.sesEkle(p, m, I.belgeKur(m), '02 Ayşe', 'diger', 0)); expect(I.srtBirlestir(p, l.map(kay))).toMatchObject({ disSes: true, ileti: 'Altyazı: 2 satır güncellendi. Dışarıdan eklediğin sesler yerinde kaldı, dinleyip denetle.' });
  expect(I.srtBirlestir(p, [satir(1, 1, 2, 'başka bir'), l[1]!]).disSes).toBe(false); expect(I.srtBirlestir(p, l).disSes).toBe(false);
  const z = p.klipler[0]!.iz; expect(I.srtBirlestir(uygula(p, I.izDegistir(p, z, { sustur: true }, 'x')), l.map(kay)).disSes).toBe(false);
});
