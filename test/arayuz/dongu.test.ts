import { describe, expect, it } from 'vitest';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { alimKur, alimYerlestir, belgeKur, sesEkle, srtEkle, uygula } from '../../src/cekirdek/islemler.ts';
import type { Medya, Proje } from '../../src/ortak/proje.ts';
import { cizilenAralik, donguAraligi, donguBasi, panelRepligi, sonrakiHiz } from '../../src/arayuz/mantik/dongu.ts';
import { anlikKonum } from '../../src/arayuz/mantik/esleme.ts';

const S = 48000, medya = (kare: number): Medya => ({ id: crypto.randomUUID(), ad: 'k', konum: { tur: 'proje', yol: `medya/kayit/${crypto.randomUUID()}.wav` }, boy: kare * 4 + 80, sha256: null, tur: 'kayit', ses: { oran: S, kanal: 1, ornekSayisi: kare, depo: 'f32' } });
const isle = (p: Proje, i: ReturnType<typeof srtEkle>): Proje => { if (!i) throw new Error('işlem kurulmadı'); return uygula(p, i, 'ileri'); };
function kur(): Proje {
  let p = isle(bosProje('a', S), srtEkle(bosProje('a', S), [[1000, 2000, 'Ayşe'], [3000, 4000, 'Can']].map(([b, s, k], i) => ({ no: i + 1, basMs: b as number, sonMs: s as number, konusan: k as string, metin: `m${i}` }))));
  for (const r of p.replikler) { const m = medya(S), b = belgeKur(m); p = isle(p, alimYerlestir(p, { medya: m, belge: b, alim: alimKur(m, b), replik: r.id, konum: r.giris })); }
  const o = medya(10 * S);
  return isle(p, sesEkle(p, o, belgeKur(o), 'Müzik', 'muzik', 0));
}
const BOS: ReadonlySet<string> = new Set();

describe('döngü', () => {
  const p = kur(), [r1, r2] = p.replikler as [Proje['replikler'][0], Proje['replikler'][0]], [k1, k2, muzik] = p.klipler as [Proje['klipler'][0], Proje['klipler'][0], Proje['klipler'][0]];
  it('bölüm: çizilen, yoksa Düzelt’te seçili klip, yoksa seçili replik', () => {
    const s = { ekran: 'kayit' as const, cizilen: null, replik: r1.id, secili: new Set([k2.id]) };
    expect(donguAraligi(p, s)).toEqual([r1.giris - 0.3 * S, r1.cikis + 0.3 * S]);
    expect(donguAraligi(p, { ...s, ekran: 'duzelt' })).toEqual([k2.bas, k2.bas + k2.uzunluk]);
    expect(donguAraligi(p, { ...s, cizilen: [5, 99999] })).toEqual([5, 99999]);
    expect(donguAraligi(p, { ...s, replik: null, secili: BOS })).toBeNull();
    expect(donguAraligi({ ...p, replikler: [{ ...r1, giris: 100, cikis: 200 }] }, s)![0]).toBe(0);
  });
  it('çizilen bölüm iki yöne de olur, çok kısası sayılmaz; dışarıdan başlayınca başa gelir', () => {
    expect(cizilenAralik(90000, 1000.4, S)).toEqual([1000, 90000]); expect(cizilenAralik(1000, 2000, S)).toBeNull();
    expect([donguBasi([10, 20], 15), donguBasi([10, 20], 20), donguBasi([10, 20], 3)]).toEqual([15, 10, 10]);
  });
  it('imleç döngünün sonunda başa sarar, geri çalarken geri gider', () => {
    expect(anlikKonum({ caliyor: true, konum: 47000, anMs: 0, dongu: [24000, 48000] }, 50, S)).toBe(25400);
    expect(anlikKonum({ caliyor: true, konum: 47000, anMs: 0, hiz: -2 }, 100, S)).toBe(47000 - 9600); expect(anlikKonum({ caliyor: true, konum: 100, anMs: 0, hiz: -8 }, 100, S)).toBe(0);
  });
  it('J ve L: aynı yönde ikiye katlanır, ters yönde 1x’e döner, 8x’te kalır', () => {
    expect([sonrakiHiz(null, 1), sonrakiHiz(1, 1), sonrakiHiz(2, 1), sonrakiHiz(4, 1), sonrakiHiz(8, 1), sonrakiHiz(8, -1), sonrakiHiz(-1, -1), sonrakiHiz(-8, 1), sonrakiHiz(null, -1)]).toEqual([1, 2, 4, 8, 8, -1, -2, 1, -1]);
  });
  it('Tekrarlar paneli seçili klibin repliğini gösterir', () => {
    const s = { ekran: 'duzelt' as const, secili: new Set([k1.id]) as ReadonlySet<string>, replik: r2.id, sonKayit: null };
    expect(panelRepligi(p, s)).toMatchObject({ tur: 'replik', replik: { id: r1.id }, son: false });
    expect(panelRepligi(p, { ...s, replik: null })).toMatchObject({ tur: 'replik', replik: { id: r1.id }, son: false });
    expect(panelRepligi(p, { ...s, ekran: 'kayit' })).toMatchObject({ replik: { id: r2.id } });
    expect(panelRepligi(p, { ...s, secili: new Set([muzik.id]) }).tur).toBe('tekrarsiz');
    expect(panelRepligi(p, { ...s, secili: new Set([k1.id, k2.id]) }).tur).toBe('coklu');
    expect(panelRepligi(p, { ...s, secili: BOS, replik: null, sonKayit: r2.id })).toMatchObject({ replik: { id: r2.id }, son: true });
    expect(panelRepligi(p, { ...s, secili: BOS, replik: null }).tur).toBe('bos');
  });
});
