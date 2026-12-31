import { expect, test } from 'vitest';
import type { Proje } from '../../src/ortak/proje.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { anaSinirlayici, anaSinirlayiciKoy, dbDogrusal, miksEksikleri, miksGoruntusu, panYasasi } from '../../src/cekirdek/miks.ts';
import { karistir } from '../../src/motor/karistir.ts';
import { rast, sec, sesMedyasi, tam } from './uretec.ts';

const uygula = (p: Proje, i: Islem | null): Proje => { if (!i) throw new Error('işlem kurulamadı'); return I.uygula(p, i, 'ileri'); };
const yol = (m: { id: string }): string => `X:\\${m.id}.wav`;
const ses = (p: Proje, kare: number, oran: number, kanal: number, konum = 0, iz = 'Özgün ses'): Proje => { const m = sesMedyasi(kare, oran, kanal); return uygula(p, I.sesEkle(p, m, I.belgeKur(m), iz, 'kilavuz', konum)); };
function cal(p: Proje, bas: number, kare: number, deger: (kaynak: number, i: number, kanal: number) => number, blok = kare): Float32Array {
  const g = miksGoruntusu(p, 1, yol), c = new Float32Array(kare * 2);
  for (let k = 0; k < kare; k += blok) {
    const n = Math.min(blok, kare - k);
    karistir(g, bas + k, n, (s, b, m) => { const { kanal, kare: boy } = g.kaynaklar[s]!; return Float32Array.from({ length: m * kanal }, (_, i) => { const f = b + Math.floor(i / kanal); return f < 0 || f >= boy ? 0 : deger(s, f, i % kanal); }); }, c.subarray(k * 2, (k + n) * 2));
  }
  return c;
}
const gurultu = (s: number, i: number, k: number): number => Math.sin(i * 12.9898 + k * 78.233 + s * 3.7) * 0.9;

test('pan yasası: motorun dengesiyle çarpımı yasanın kendisidir', () => {
  for (const yasa of [-3, -4.5, -6] as const) for (const pan of [-1, -0.5, 0, 0.3, 1]) {
    const { denge, mono } = panYasasi(pan, yasa), sol = mono * (denge > 0 ? 1 - denge : 1), sag = mono * (denge < 0 ? 1 + denge : 1), a = (pan + 1) * Math.PI / 4, us = yasa / -3;
    expect(sol).toBeCloseTo(Math.cos(a) ** us, 12); expect(sag).toBeCloseTo(Math.sin(a) ** us, 12);
  }
  expect(20 * Math.log10(panYasasi(0, -3).mono)).toBeCloseTo(-3.0103, 3);
  expect(panYasasi(0.4, 0)).toEqual({ denge: 0.4, mono: 1 });
});
test('mono ortada -3 dB, yanda 0 dB; stereo ortada değişmez; iz, klip ve ana düzey çarpılır', () => {
  let p = ses(bosProje('x', 48000), 1000, 48000, 1);
  const iz = p.izler[0]!.id, bir = (): number => 1;
  expect(cal(p, 10, 1, bir)[0]).toBeCloseTo(Math.SQRT1_2, 6);
  expect([...cal(uygula(p, I.izDegistir(p, iz, { pan: 1 }, '')), 10, 1, bir)]).toEqual([0, 1]);
  const q = ses(bosProje('x', 48000), 1000, 48000, 2);
  expect([...cal(q, 10, 1, bir)]).toEqual([1, 1]);
  p = uygula(q, I.klipKazanc(q, [q.klipler[0]!.id], -6)); p = uygula(p, I.izDegistir(p, p.izler[0]!.id, { kazanc: -3 }, '')); p = uygula(p, I.izDegistir(p, p.master.id, { kazanc: -1 }, ''));
  expect(cal(p, 10, 1, bir)[0]).toBeCloseTo(dbDogrusal(-10), 6);
  expect(dbDogrusal('-inf')).toBe(0);
  expect(cal(uygula(p, I.izDegistir(p, p.izler[0]!.id, { kazanc: '-inf' }, '')), 10, 1, bir)[0]).toBe(0);
});
test('sustur, solo, soloKoru, faz, klip susturma, eksik dosya', () => {
  let p = ses(ses(bosProje('x', 48000), 100, 48000, 2), 100, 48000, 2, 0, 'B');
  const [a, b] = p.izler.map(z => z.id) as [string, string], d = (s: number): number => s ? 0.25 : 0.5, bak = (q: Proje): number => cal(q, 5, 1, d)[0]!;
  const iz = (q: Proje, id: string, x: object): Proje => uygula(q, I.izDegistir(q, id, x, ''));
  expect(bak(p)).toBe(0.75); expect(bak(iz(p, a, { sustur: true }))).toBe(0.25); expect(bak(iz(p, a, { solo: true }))).toBe(0.5);
  expect(bak(iz(iz(p, a, { solo: true }), b, { soloKoru: true }))).toBe(0.75); expect(bak(iz(iz(p, a, { solo: true }), a, { sustur: true }))).toBe(0); expect(bak(iz(p, b, { fazTers: true }))).toBe(0.25);
  expect(miksGoruntusu({ ...p, klipler: p.klipler.map((k, i) => ({ ...k, sustur: i === 0 })) }, 1, yol).klipler.map(k => k.iz)).toEqual([1]);
  const g = miksGoruntusu(p, 3, m => m.id === p.medya[0]!.id ? null : yol(m)); expect(g.klipler).toHaveLength(1); expect(g.surum).toBe(3); expect(g.uzunluk).toBe(100);
  p = { ...p, klipler: p.klipler.map(k => ({ ...k, zarflar: [{ hedef: 'pan', acik: true, noktalar: [{ t: 0, d: 0, ara: 'dogrusal' }] }] })) };
  expect(miksEksikleri(p)).toHaveLength(1);
});
test('44,1 kHz kaynak 48 kHz projede: konum tam, uzunluk yukarı yuvarlanır, sinüs doğru perdede', () => {
  const p = ses(bosProje('x', 48000), 44100, 44100, 2, 480), k = p.klipler[0]!;
  expect(k.uzunluk).toBe(48000);
  const s = uygula(p, I.klipKirp(p, k.id, 'bas', 481)), g = miksGoruntusu(s, 1, yol);
  expect(g.klipler[0]!.kaynakBas).toBe(44100 / 48000);
  const c = cal(p, 5000, 2000, (_s, i) => Math.sin(2 * Math.PI * 1000 * i / 44100));
  for (let i = 0; i < 2000; i++) if (Math.abs(c[i * 2]! - Math.sin(2 * Math.PI * 1000 * (5000 - 480 + i) / 48000)) > 1e-4) throw new Error(`${i}`);
});
test('yumuşatmanın çapraz olup olmadığı motora taşınır; panelden verilen çapraz değildir', () => {
  let p = ses(bosProje('x', 48000), 6000, 48000, 1, 0); const id = p.klipler[0]!.id, bak = (q: Proje): unknown[] => { const k = miksGoruntusu(q, 1, m => m.id).klipler[0]!; return [k.girisFade, k.girisCapraz, k.cikisFade, k.cikisCapraz]; };
  p = uygula(p, I.klipFade(p, id, 'giris', 100)); expect(bak(p)).toEqual([100, false, 0, false]);
  p = { ...p, klipler: p.klipler.map(k => ({ ...k, cikisFade: { uzunluk: 50, egri: 'kosinus' as const, bukum: 0, capraz: true } })) }; expect(bak(p)).toEqual([100, false, 50, true]);
});
test('bölünen klip ses değiştirmez: her oranda, her blok boyunda bit bit aynı', () => {
  const r = rast(11);
  for (let n = 0; n < 60; n++) {
    const oran = sec(r, [44100, 48000, 96000, 192000]), kanal = tam(r, 1, 2), po = sec(r, [44100, 48000] as const);
    let p = ses(bosProje('x', po), 6000, oran, kanal, tam(r, 0, 300));
    if (n % 3 === 0) p = ses(p, 3000, oran, kanal, 500);
    const u = p.klipler[0]!.uzunluk;
    p = uygula(p, I.klipFade(p, p.klipler[0]!.id, 'giris', tam(r, 1, u >> 3))); p = uygula(p, I.klipFade(p, p.klipler[0]!.id, 'cikis', tam(r, 1, u >> 3)));
    const son = p.klipler[0]!.bas + u, once = cal(p, 0, son + 50, gurultu);
    let q = p, bolme = 0;
    for (let i = 0; i < 12; i++) { const x = I.klipBol(q, q.klipler.map(k => k.id), tam(r, 1, son)); if (x) { q = uygula(q, x); bolme++; } }
    expect(bolme).toBeGreaterThan(2);
    const sonra = cal(q, 0, son + 50, gurultu, tam(r, 7, 900));
    for (let i = 0; i < once.length; i++) if (once[i] !== sonra[i]) throw new Error(`tur ${n}, örnek ${i}: ${once[i]} ${sonra[i]}`);
  }
});
test('B66: değiştirilmiş, gizli video miksin boyunu uzatmaz', () => {
  const v = (): Proje['medya'][number] => { const m = { ...sesMedyasi(1), tur: 'video' as const, video: { en: 1, boy: 1, hiz: null, kareSayisi: 1 } }; delete (m as { ses?: unknown }).ses; return m; };
  const p = uygula(bosProje('x', 48000), I.videoEkle(bosProje('x', 48000), v(), 600 * 48000)), q = uygula(p, I.videoEkle(p, v(), 60 * 48000));
  expect(miksGoruntusu(q, 1, yol).uzunluk).toBe(60 * 48000);
});
test('ana çıkış sınırlayıcısı: açılır, kapanır, geri alınır; çalınan efekt eksik sayılmaz', () => {
  const p = ses(bosProje('x', 48000), 1000, 48000, 1), i = anaSinirlayiciKoy(p, true)!, a = I.uygula(p, i, 'ileri');
  expect(miksGoruntusu(p, 1, yol).anaZincir).toEqual([]); expect(anaSinirlayiciKoy(p, false)).toBeNull(); expect(anaSinirlayiciKoy(a, true)).toBeNull();
  expect(miksGoruntusu(a, 1, yol).anaZincir).toMatchObject([{ kimlik: 'limiter', etkin: true, ayar: { esik: -1, tavan: -1 } }]);
  expect(miksEksikleri(a)).toEqual([]);
  const k = uygula(a, anaSinirlayiciKoy(a, false));
  expect(miksGoruntusu(k, 1, yol).anaZincir).toEqual([]); expect(uygula(k, anaSinirlayiciKoy(k, true)).master.efektler).toHaveLength(1); expect(anaSinirlayici(k)?.acik).toBe(false);
  expect(I.uygula(a, i, 'geri')).toEqual(p);
  expect(miksEksikleri({ ...p, izler: p.izler.map(z => ({ ...z, efektler: [{ ...anaSinirlayici(a)!, konum: 'faderSonra' }] })) })).toHaveLength(1);
});
test('sağ sol: tek kanallı kaynak eşit güçle dağılır, stereo kaynakta yalnız karşı taraf kısılır', () => {
  const tepe = (p: Proje, f: (n: number, c: number) => number): [number, number] => { const v = cal(p, 0, 960, (_k, n, c) => f(n, c)); let l = 0, r = 0; for (let i = 0; i < v.length; i += 2) { l = Math.max(l, Math.abs(v[i]!)); r = Math.max(r, Math.abs(v[i + 1]!)); } return [l, r]; };
  const kur = (kanal: number, pan: number): Proje => { const p = bosProje('x', 48000), m = sesMedyasi(48000, 48000, kanal), q = uygula(p, I.sesEkle(p, m, I.belgeKur(m), 'Ses', 'diger', 0)), z = q.izler.at(-1)!.id; return pan ? uygula(q, I.izDegistir(q, z, { pan }, '')) : q; };
  const sinus = (n: number): number => 0.8 * Math.sin(2 * Math.PI * 1000 * n / 48000), iki = (n: number, c: number): number => sinus(n) * (c ? 0.5 : 1), y = Math.SQRT1_2;
  for (const [pan, l, r] of [[-1, 1, 0], [0, y, y], [1, 0, 1], [0.45, Math.cos(1.45 * Math.PI / 4), Math.sin(1.45 * Math.PI / 4)]] as const) { const [a, b] = tepe(kur(1, pan), sinus); expect(a).toBeCloseTo(0.8 * l, 5); expect(b).toBeCloseTo(0.8 * r, 5); expect(a * a + b * b).toBeCloseTo(0.64, 5); }
  for (const pan of [-1, -0.4, 0, 0.45, 1]) { const [a, b] = tepe(kur(2, pan), iki), aci = (pan + 1) * Math.PI / 4, o = pan > 0 ? 1 / Math.tan(aci) : pan < 0 ? Math.tan(aci) : 1; expect(a).toBeCloseTo(0.8 * (pan > 0 ? o : 1), 5); expect(b).toBeCloseTo(0.4 * (pan < 0 ? o : 1), 5); }
});
