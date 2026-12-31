import { expect, test } from 'vitest';
import type { Klip, Proje } from '../../src/ortak/proje.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import { bosProje, RENKLER } from '../../src/cekirdek/bosProje.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { projeOku, projeYaz } from '../../src/cekirdek/sema.ts';
import { kaliciyla, rast, rastgeleIslem, sesMedyasi, tam, yeni } from './uretec.ts';

const uygula = (p: Proje, i: Islem | null): Proje => { if (!i) throw new Error('işlem kurulamadı'); return I.uygula(p, i, 'ileri'); };
const dondur = <T>(x: T): T => { if (typeof x === 'object' && x !== null && !Object.isFrozen(x)) { Object.freeze(x); for (const v of Object.values(x)) dondur(v); } return x; };
function hazir(): { p: Proje; k: Klip; rep: string } {
  let p = uygula(bosProje('Deneme', 48000), I.srtEkle(bosProje('x', 48000), [{ no: 1, basMs: 1000, sonMs: 2000, metin: 'merhaba', konusan: 'Ayşe' }]));
  const m = sesMedyasi(96000), b = I.belgeKur(m), rep = p.replikler[0]!.id;
  p = uygula(p, I.alimYerlestir(p, { medya: m, belge: b, alim: I.alimKur(m, b), replik: rep, konum: 40000 }));
  return { p: dondur(p), k: p.klipler[0]!, rep };
}

test('birden çok klibin düzeyi birlikte kayar, aralarındaki fark korunur', () => {
  const { p: p0, k } = hazir(), l = [-8.5, 0, '-inf', -3] as const, klip = l.map((kazanc, i) => ({ ...k, id: crypto.randomUUID(), kazanc })), p = { ...p0, klipler: klip }, ids = klip.map(x => x.id), son = (db: number | '-inf', q: Proje = p) => uygula(q, I.klipKazanc(q, ids, db)).klipler.map(x => x.kazanc);
  expect(I.enYuksekKazanc(p.klipler)).toBe(0);
  expect(son(-1.1)).toEqual([-9.6, -1.1, '-inf', -4.1]); expect(son(12)).toEqual([3.5, 12, '-inf', 9]); expect(son('-inf')).toEqual(['-inf', '-inf', '-inf', '-inf']);
  expect(son(-3, uygula(p, I.klipKazanc(p, ids, '-inf')))).toEqual([-11.5, -3, '-inf', -6]); expect(I.klipKazanc(p, ids, 0)).toBeNull();
});
test('birlikte kapatılan klipler açılınca aralarındaki fark geri gelir; tek tek kapatılan klip düz açılır', () => {
  const { p: p0, k } = hazir(), klip = ([-8.8, 0, -3] as const).map(kazanc => ({ ...k, id: crypto.randomUUID(), kazanc })), p = { ...p0, klipler: klip }, [a, b, c] = klip.map(x => x.id) as [string, string, string];
  const yap = (q: Proje, ids: string[], db: number | '-inf'): Proje => { const i = I.klipKazanc(q, ids, db)!, s = uygula(q, i); expect(I.uygula(s, i, 'geri')).toEqual(q); return s; }, duzey = (q: Proje) => q.klipler.map(x => x.kazanc);
  const kapali = yap(p, [a, b, c], '-inf'); expect(I.klipKazanc(kapali, [a, b, c], '-inf')).toBeNull(); expect(projeOku(projeYaz({ bicim: 'resona-proje', surum: [1, 0], gerekenler: [], nesil: 1, oncekiOzet: null, yazan: '', yazildi: '', proje: kapali }, []).bayt).dosya.proje).toEqual(kapali);
  const acik = yap(kapali, [a, b, c], 6); expect(duzey(acik)).toEqual([-2.8, 6, 3]); expect(acik.klipler.every(x => !('ekler' in x))).toBe(true);
  expect(duzey(yap(kapali, [a, c], -4))).toEqual([-9.8, '-inf', -4]); expect(duzey(yap(kapali, [a], 2))).toEqual([2, '-inf', '-inf']); expect(duzey(yap(yap(yap(acik, [a, b, c], '-inf'), [a, b], 0), [c], 0))).toEqual([-8.8, 0, 0]);
  const tek = yap(yap(p, [a], '-inf'), [b], '-inf'); expect(duzey(yap(tek, [a, b], -5))).toEqual([-5, -5, -3]);
});
test('yeni iz ve karakter, kullanılmayan rengi alır; hepsi kullanılmışsa en azını', () => {
  let p = uygula(bosProje('x', 48000), I.srtEkle(bosProje('x', 48000), ['Ayşe', 'Murat', 'Zeynep', 'Can', 'Ayşe'].map((konusan, i) => ({ no: i + 1, basMs: i * 1000, sonMs: i * 1000 + 900, metin: `söz ${i}`, konusan }))));
  for (const no of [0, 3]) { const m = sesMedyasi(4800), b = I.belgeKur(m); p = uygula(p, I.alimYerlestir(p, { medya: m, belge: b, alim: I.alimKur(m, b), replik: p.replikler[no]!.id, konum: no * 48000 })); }
  const dolu = new Set(p.karakterler.map(k => k.renk)), m = sesMedyasi(4800); expect(dolu.size).toBe(4);
  const q = uygula(p, I.sesEkle(p, m, I.belgeKur(m), '02 Ayşe', 'diger', 0)); expect(dolu.has(q.izler.at(-1)!.renk)).toBe(false);
  let r = uygula(q, I.izEkle(q, 'a')); r = uygula(r, I.klipTasiYeniIze(r, [r.klipler[0]!.id, r.klipler[2]!.id], 0)); r = uygula(r, I.replikKisi(r, r.replikler[0]!.id, 'Yeni kişi'));
  const l = [...r.izler.slice(3), ...r.karakterler].map(v => v.renk); expect(new Set(l.slice(0, 4)).size).toBe(4); expect(l.slice(0, 4).some(x => dolu.has(x))).toBe(false); expect(r.karakterler).toHaveLength(5);
  let b = bosProje('x', 48000); for (let i = 0; i < 16; i++) b = uygula(b, I.izEkle(b, `${i}`)); for (const renk of RENKLER) expect(b.izler.filter(z => z.renk === renk)).toHaveLength(2);
});
test('10.000 rastgele işlem: her adımda geri al özdeş; sonra tümü geri, tümü ileri aynı durum', () => {
  const r = rast(42), ilk = dondur(bosProje('Rastgele', 48000)), gecmis: Islem[] = [];
  let p: Proje = ilk, atlanan = 0;
  while (gecmis.length < 10_000) {
    const i = rastgeleIslem(r, p);
    if (!i) { if (++atlanan > 60_000) throw new Error('üreteç tıkandı'); continue; }
    const s = I.uygula(p, i, 'ileri');
    if (gecmis.length % 10 === 0) {
      dondur(p);
      expect(I.uygula(s, i, 'geri')).toEqual(kaliciyla(p, i));
      expect(I.uygula(I.uygula(s, i, 'geri'), i, 'ileri')).toEqual(s);
    }
    gecmis.push(i); p = s;
  }
  const son = JSON.stringify(p);
  let g = p;
  for (const i of gecmis.toReversed()) g = I.uygula(g, i, 'geri');
  expect({ ...g, medya: [], belgeler: [], alimlar: [] }).toEqual({ ...ilk, medya: [], belgeler: [], alimlar: [] });
  expect(g.alimlar.length).toBeGreaterThan(100);
  const bas = JSON.stringify(g);
  let y = g;
  for (const i of gecmis) y = I.uygula(y, i, 'ileri');
  expect(JSON.stringify({ ...y, medya: 0, belgeler: 0, alimlar: 0 })).toBe(JSON.stringify({ ...p, medya: 0, belgeler: 0, alimlar: 0 }));
  for (const t of ['medya', 'belgeler', 'alimlar'] as const) expect(new Map(y[t].map(v => [v.id, v]))).toEqual(new Map(p[t].map(v => [v.id, v])));
  let z = y;
  for (const i of gecmis.toReversed()) z = I.uygula(z, i, 'geri');
  expect({ ...z, medya: 0, belgeler: 0, alimlar: 0 }).toEqual({ ...g, medya: 0, belgeler: 0, alimlar: 0 });
  expect(JSON.stringify(ilk)).not.toBe(bas);
  const o = projeOku(projeYaz({ bicim: 'resona-proje', surum: [1, 0], gerekenler: [], nesil: 1, oncekiOzet: null, yazan: '', yazildi: '', proje: JSON.parse(son) }, []).bayt);
  expect(o.dosya.proje).toEqual(p); expect(o.uyarilar).toEqual([]); expect(o.artiklar).toEqual([]);
});

test('kayıt karakterin izine, duyulduğu yere oturur; yeniden kaydedince eski klip kalkar, tekrar kalır', () => {
  const { p, k, rep } = hazir();
  expect(p.izler.map(z => z.ad)).toEqual(['Özgün ses', 'Ayşe']);
  expect(k).toMatchObject({ iz: p.izler[1]!.id, bas: 40000, uzunluk: 96000, icerikBas: 0 });
  expect(p.alimlar[0]).toMatchObject({ ankraj: -8000, replik: rep });
  expect(p.replikler[0]).toMatchObject({ durum: 'kaydedildi', giris: 48000 });
  const m = sesMedyasi(44100, 44100), b = I.belgeKur(m), i = I.alimYerlestir(p, { medya: m, belge: b, alim: I.alimKur(m, b, { gecikme: 441 }), replik: rep, konum: 48000 })!;
  const s = I.uygula(p, i, 'ileri');
  expect(s.klipler).toHaveLength(1); expect(s.alimlar).toHaveLength(2); expect(s.medya).toHaveLength(2);
  expect(s.klipler[0]).toMatchObject({ bas: 48000, icerikBas: 480, uzunluk: 47520 });
  const g = I.uygula(s, i, 'geri');
  expect(g.klipler).toEqual(p.klipler); expect(g.replikler).toEqual(p.replikler); expect(g.alimlar).toHaveLength(2); expect(g.medya).toHaveLength(2);
  expect(I.uygula(g, i, 'ileri')).toEqual(s);
  const e = uygula(s, I.alimSec(s, rep, s.alimlar[0]!.id));
  expect(e.klipler).toHaveLength(1); expect(e.klipler[0]).toMatchObject({ bas: 40000, uzunluk: 96000 }); expect(e.replikler[0]!.durum).toBe('secildi');
  expect(I.alimSec(e, rep, s.alimlar[0]!.id)).toBeNull();
});
test('çizelgenin başından önce başlayan kayıt: sıfırdan öncesi klipte yok, dosyada durur', () => {
  const { p, rep } = hazir(), m = sesMedyasi(10_000), b = I.belgeKur(m);
  const s = uygula(p, I.alimYerlestir(p, { medya: m, belge: b, alim: I.alimKur(m, b), replik: null, konum: -4000 }));
  expect(s.klipler.at(-1)).toMatchObject({ bas: 0, icerikBas: 4000, uzunluk: 6000 }); expect(s.replikler[0]).toMatchObject({ giris: 0, cikis: 6000, metin: '' });
  const m2 = sesMedyasi(100), b2 = I.belgeKur(m2), t = uygula(p, I.alimYerlestir(p, { medya: m2, belge: b2, alim: I.alimKur(m2, b2), replik: yeni(), konum: -4000 }));
  expect(t.klipler).toHaveLength(1); expect(t.alimlar.at(-1)).toMatchObject({ replik: null, ankraj: -4000 });
  expect(rep).toBeTruthy();
});
test('klip sınırları', () => {
  const { p, k } = hazir(), ilk = (x: Proje): Klip => x.klipler[0]!;
  expect(ilk(uygula(p, I.klipTasi(p, [k.id], -90_000)))).toMatchObject({ bas: 0, icerikBas: 0 });
  expect(I.klipTasi(p, [k.id], 0)).toBeNull(); expect(I.klipTasi(p, [yeni()], 5)).toBeNull(); expect(I.klipTasi(p, [k.id], 5, yeni())).toBeNull(); expect(I.klipTasi(p, [k.id], NaN)).toBeNull();
  const a = uygula(p, I.klipKirp(p, k.id, 'bas', 50_000));
  expect(ilk(a)).toMatchObject({ bas: 50_000, icerikBas: 10_000, uzunluk: 86_000 });
  expect(ilk(uygula(a, I.klipKirp(a, k.id, 'bas', 0)))).toEqual(k);
  expect(I.klipKirp(p, k.id, 'son', 1e9)).toBeNull();
  expect(ilk(uygula(p, I.klipKirp(p, k.id, 'son', 0)))).toMatchObject({ uzunluk: 1 });
  const f = uygula(p, I.klipFade(p, k.id, 'giris', 1e9)), f2 = uygula(f, I.klipKirp(f, k.id, 'son', 41_000));
  expect(ilk(f).girisFade!.uzunluk).toBe(96_000); expect(ilk(f2).girisFade!.uzunluk).toBe(1000);
  expect(I.klipFade(f, k.id, 'cikis', 50)).toBeNull(); expect(ilk(uygula(f, I.klipFade(f, k.id, 'giris', 0))).girisFade).toBeNull();
  expect(I.klipKazanc(p, [k.id], 49)).toBeNull(); expect(I.klipKazanc(p, [k.id], NaN)).toBeNull(); expect(I.klipKazanc(p, [k.id], 0)).toBeNull();
  const kilitli = { ...p, klipler: [{ ...k, kilit: 'tam' as const }] };
  for (const i of [I.klipTasi(kilitli, [k.id], 5), I.klipSil(kilitli, [k.id]), I.klipBol(kilitli, [k.id], 60_000), I.klipKirp(kilitli, k.id, 'son', 60_000), I.izSil(kilitli, k.iz)]) expect(i).toBeNull();
});
test('bölme: parçalar bitişik, kat sırası aynı, fade içinde bölünmez; silinen son parça repliği boşaltır', () => {
  const { p, k, rep } = hazir(), f = uygula(p, I.klipFade(p, k.id, 'giris', 1000));
  expect(I.klipBol(f, [k.id], 40_500)).toBeNull(); expect(I.klipBol(p, [k.id], 40_000)).toBeNull(); expect(I.klipBol(p, [k.id], 136_000)).toBeNull();
  const s = uygula(f, I.klipBol(f, [k.id], 41_000));
  expect(s.klipler).toHaveLength(2);
  expect(s.klipler[0]).toMatchObject({ id: k.id, bas: 40_000, uzunluk: 1000 }); expect(s.klipler[1]).toMatchObject({ bas: 41_000, uzunluk: 95_000, icerikBas: 1000, girisFade: null });
  const t = uygula(s, I.klipSil(s, [k.id])), u = uygula(t, I.klipSil(t, [t.klipler[0]!.id]));
  expect(t.replikler[0]!.durum).toBe('kaydedildi'); expect(u.replikler[0]).toMatchObject({ id: rep, durum: 'bos', comp: [] }); expect(u.alimlar).toHaveLength(1);
});
test('yumuşatma kesince, kırpınca, taşıyınca, yeni ize çıkınca doğru kalır; ikisi hiçbir zaman klibi aşmaz', () => {
  const { p, k } = hazir(), ilk = (x: Proje): Klip => x.klipler[0]!, boy = (x: Klip): [number, number] => [x.girisFade?.uzunluk ?? 0, x.cikisFade?.uzunluk ?? 0];
  const g = uygula(p, I.klipFade(p, k.id, 'giris', 20_000)), f = uygula(g, I.klipFade(g, k.id, 'cikis', 30_000)); expect(boy(ilk(f))).toEqual([20_000, 30_000]);
  expect(boy(ilk(uygula(f, I.klipFade(f, k.id, 'giris', 1e9))))).toEqual([66_000, 30_000]); expect(boy(ilk(uygula(f, I.klipFade(f, k.id, 'cikis', 1e9))))).toEqual([20_000, 76_000]);
  expect(I.klipFade(f, k.id, 'giris', 20_000)).toBeNull(); expect(boy(ilk(uygula(f, I.klipFade(f, k.id, 'giris', -50))))).toEqual([0, 30_000]);
  const b = uygula(f, I.klipBol(f, [k.id], k.bas + 40_000)); expect(b.klipler.map(boy)).toEqual([[20_000, 0], [0, 30_000]]); expect(I.klipBol(f, [k.id], k.bas + 19_999)).toBeNull(); expect(I.klipBol(f, [k.id], k.bas + 66_001)).toBeNull();
  for (const [kenar, konum, bek] of [['bas', k.bas + 60_000, [6000, 30_000]], ['son', k.bas + 40_000, [20_000, 20_000]], ['bas', k.bas + 80_000, [0, 16_000]], ['son', k.bas + 5000, [5000, 0]]] as const) { const x = ilk(uygula(f, I.klipKirp(f, k.id, kenar, konum))); expect(boy(x)).toEqual(bek); expect(boy(x)[0] + boy(x)[1]).toBeLessThanOrEqual(x.uzunluk); }
  for (const i of [I.klipTasi(f, [k.id], 5000), I.klipTasiYeniIze(f, [k.id], 0)]) { const x = ilk(uygula(f, i)); expect(x.girisFade).toEqual(ilk(f).girisFade); expect(x.cikisFade).toEqual(ilk(f).cikisFade); }
});
test('üst üste bırakılan klip üstte durur; grup iz farkını korur', () => {
  let { p } = hazir();
  const a = p.klipler[0]!.id, m = sesMedyasi(96000);
  p = uygula(p, I.sesEkle(p, m, I.belgeKur(m), 'Özgün ses', 'kilavuz', 0));
  const b = p.klipler[1]!.id, t = uygula(p, I.klipTasi(p, [b], 10, p.izler[1]!.id));
  expect(t.klipler[1]!.kat).toBeGreaterThan(t.klipler[0]!.kat);
  expect(I.klipTasi(p, [b, a], 10, p.izler[1]!.id)).toBeNull();
p = uygula(p, I.izEkle(p, 'Yeni'));
  const g = uygula(p, I.klipTasi(p, [b, a], 10, p.izler[1]!.id));
  expect(g.klipler.map(k => [k.bas, k.iz])).toEqual([[40_010, p.izler[2]!.id], [10, p.izler[1]!.id]]);
});
test('SRT: karakterler birleşir, zaman örneğe yuvarlanır, ikinci dosya araya girer', () => {
  const p = bosProje('x', 44100), s = uygula(p, I.srtEkle(p, [{ no: 7, basMs: 1, sonMs: 1001, metin: 'a', konusan: 'AYŞE' }, { no: 8, basMs: 5000, sonMs: 5000, metin: 'b', konusan: 'Ayşe' }, { no: 9, basMs: 9000, sonMs: 9500, metin: 'c', konusan: null }]));
  expect(s.karakterler.map(k => k.ad)).toEqual(['AYŞE', 'Konuşan']); expect(s.replikler.map(r => [r.no, r.giris, r.cikis])).toEqual([[1, 44, 44144], [2, 220500, 220501], [3, 396900, 418950]]);
  const t = uygula(s, I.srtEkle(s, [{ no: 1, basMs: 2000, sonMs: 3000, metin: 'araya', konusan: 'ayşe' }], { ...sesMedyasi(1), tur: 'altyazi', konum: { tur: 'proje', yol: 'medya/altyazi/a.srt' } }));
  expect(t.replikler.map(r => r.metin)).toEqual(['a', 'araya', 'b', 'c']); expect(t.karakterler).toHaveLength(2); expect(t.altyazilar).toHaveLength(1); expect(t.replikler[1]!.altyazi).toMatchObject({ basMs: 2000 });
  expect(I.srtEkle(p, [])).toBeNull();
  expect(I.srtEkle(p, Array.from({ length: 10_001 }, (_, i) => ({ no: i, basMs: i, sonMs: i + 1, metin: '', konusan: null })))).toBeNull();
});
test('replik ve iz: silinen repliğin tekrarı durur; geçersiz istek null', () => {
  const { p, k, rep } = hazir(), s = uygula(p, I.replikSil(p, [rep]));
  expect(s.alimlar[0]).toMatchObject({ replik: null, ankraj: 40_000 }); expect(s.klipler).toEqual([k]);
  expect(I.replikDegistir(p, rep, { cikis: 0 })).toBeNull(); expect(I.replikDegistir(p, rep, { metin: 'x'.repeat(5000) })).toBeNull(); expect(I.replikDegistir(p, rep, { metin: 'merhaba' })).toBeNull();
  expect(uygula(p, I.replikDegistir(p, rep, { metin: 'yeni' })).replikler[0]).toMatchObject({ metin: 'yeni', surum: 2 });
  expect(uygula(p, I.replikEkle(p, { giris: 5, cikis: 10 })).replikler[0]).toMatchObject({ no: 2, giris: 5 });
  expect(I.izDegistir(p, p.izler[0]!.id, { id: yeni() } as never, 'x')).toBeNull(); expect(I.izDegistir(p, p.izler[0]!.id, { __proto__x: 1 } as never, 'x')).toBeNull(); expect(I.izDegistir(p, p.izler[0]!.id, { pan: 2 }, 'x')).toBeNull();
  expect(uygula(p, I.izDegistir(p, p.master.id, { kazanc: -6 }, 'Ana')).master.kazanc).toBe(-6);
  const z = uygula(p, I.izSil(p, k.iz)); expect(z.klipler).toHaveLength(0); expect(z.alimlar).toHaveLength(1);
});
test('farkIslemi: herhangi iki hâl arasında tek adımda gidip gelinir', () => {
  const r = rast(9); let p: Proje = bosProje('x', 48000); const haller = [p];
  for (let i = 0; i < 1500; i++) { const x = rastgeleIslem(r, p); if (x) p = I.uygula(p, x, 'ileri'); if (i % 100 === 0) haller.push(p); }
  for (let i = 0; i < 100; i++) {
    const a = haller[tam(r, 0, haller.length - 1)]!, b = haller[tam(r, 0, haller.length - 1)]!, d = I.farkIslemi(a, b, 'dön');
    if (!d) continue;
    const s = I.uygula(a, d, 'ileri');
    expect({ ...s, medya: 0, belgeler: 0, alimlar: 0 }).toEqual({ ...b, id: a.id, medya: 0, belgeler: 0, alimlar: 0 });
    for (const x of [...a.alimlar, ...b.alimlar]) if (!s.alimlar.some(y => y.id === x.id)) throw new Error('tekrar kayboldu');
    expect(I.uygula(s, d, 'geri')).toEqual(a);
  }
});
test('büyük düzenleme hızlıdır: 10.000 replik ekle, 20.000 klibi böl ve sil', () => {
  let p: Proje = bosProje('x', 48000);
  const t = performance.now();
  p = uygula(p, I.srtEkle(p, Array.from({ length: 10_000 }, (_, i) => ({ no: i, basMs: i * 100, sonMs: i * 100 + 90, metin: 's', konusan: 'A' }))));
  const m = sesMedyasi(1e9), b = I.belgeKur(m); p = uygula(p, I.sesEkle(p, m, b, 'Özgün ses', 'kilavuz', 0));
  const k = p.klipler[0]!; p = { ...p, klipler: Array.from({ length: 20_000 }, () => ({ ...k, id: yeni() })) };
  const ids = p.klipler.map(x => x.id), i = I.klipBol(p, ids, 500)!, s = I.uygula(p, i, 'ileri');
  expect(s.klipler).toHaveLength(40_000); expect(I.uygula(s, i, 'geri')).toEqual(p);
  const d = I.klipSil(s, s.klipler.map(x => x.id))!; expect(I.uygula(I.uygula(s, d, 'ileri'), d, 'geri')).toEqual(s);
  expect(performance.now() - t).toBeLessThan(15_000);
});
