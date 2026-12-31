import { describe, expect, test } from 'vitest';
import type { MiksGoruntusu, MiksKlibi } from '../../src/ortak/sozlesme.ts';
import { gerekenler, izBilgisi, karistir, type KaynakOku } from '../../src/motor/karistir.ts';
import { AkisCevirici } from '../../src/ana/akis-cevirici.ts';

const klip = (k: Partial<MiksKlibi>): MiksKlibi => ({ kaynak: 'a', iz: 0, bas: 0, uzunluk: 1000, kaynakBas: 0, kazanc: 1, girisFade: 0, cikisFade: 0, kat: 0, ...k });
const g = (klipler: MiksKlibi[], ek: Partial<MiksGoruntusu> = {}): MiksGoruntusu => ({
  surum: 1, oran: 48000, kaynaklar: [{ id: 'a', yol: 'a', oran: 48000, kanal: 1, kare: 100000 }, { id: 'b', yol: 'b', oran: 48000, kanal: 2, kare: 100000 }],
  izler: ['a', 'b'].map(id => ({ id, kazanc: 1, pan: 0, mono: 1, sustur: false, solo: false, zincir: [] })), klipler, anaZincir: [], anaKazanc: 1, uzunluk: 100000, ...ek,
});
const oku = (gg: MiksGoruntusu, f = (k: number, n: number, c: number): number => (k === 1 && c === 1 ? -1 : 1) * (n + 1) / 2 ** 20): KaynakOku => (k, bas, kare) => {
  const s = gg.kaynaklar[k]!, v = new Float32Array(kare * s.kanal);
  for (let i = 0; i < kare; i++) for (let c = 0; c < s.kanal; c++) if (bas + i >= 0 && bas + i < s.kare) v[i * s.kanal + c] = f(k, bas + i, c);
  return v;
};
function hepsi(gg: MiksGoruntusu, konum: number, kare: number, bloklar: number[], o = oku(gg)): Float32Array {
  const c = new Float32Array(kare * 2);
  for (let n = 0, i = 0; n < kare; i++) { const m = Math.min(bloklar[i % bloklar.length]!, kare - n); karistir(gg, konum + n, m, o, c.subarray(n * 2, (n + m) * 2)); n += m; }
  return c;
}

describe('karistir', () => {
  test('klip doğru örnekte başlar, kaynağı doğru yerden okur, biter', () => {
    const c = hepsi(g([klip({ bas: 100, uzunluk: 50, kaynakBas: 7 })]), 0, 200, [200]);
    for (let n = 0; n < 200; n++) { const b = n >= 100 && n < 150 ? (n - 100 + 7 + 1) / 2 ** 20 : 0; expect(c[2 * n]).toBe(b); expect(c[2 * n + 1]).toBe(b); }
  });
  test('blok boyu sonucu değiştirmez (örneği örneğine)', () => {
    const gg = g([klip({ uzunluk: 9000, girisFade: 500, cikisFade: 700, kazanc: 0.7 }), klip({ kaynak: 'b', iz: 1, bas: 3000, uzunluk: 5000, girisFade: 33 }), klip({ kaynak: 'c', iz: 1, bas: 5000, uzunluk: 9000, kat: 1, girisFade: 900, kaynakBas: 12.5 })],
      { kaynaklar: [...g([]).kaynaklar, { id: 'c', yol: 'c', oran: 44100, kanal: 2, kare: 100000 }] });
    const o = oku(gg, (k, n, c) => Math.sin(n * (0.01 + k * 0.03 + c * 0.007)) * 0.5), a = hepsi(gg, -200, 20000, [20000], o);
    for (const b of [[1, 7, 512], [512], [333, 4096, 64]]) expect(Buffer.compare(Buffer.from(hepsi(gg, -200, 20000, b, o).buffer), Buffer.from(a.buffer))).toBe(0);
    expect(a.some(x => x !== 0)).toBe(true);
  });
  test('mono pan çarpanı: zincirsiz izde klip kazancına çarpılmış hâliyle bit eşit, yalnız tek kanallı kaynağa', () => {
    const mono = Math.cos(0.9), k = (c: number): MiksKlibi[] => [klip({ kazanc: 0.7 * c, girisFade: 333 }), klip({ kazanc: 1.3 * c, bas: 400, kat: 1, cikisFade: 90 }), klip({ kaynak: 'b', kazanc: 0.9, bas: 700 })];
    const iz = (x: object): MiksGoruntusu['izler'] => g([]).izler.map(z => ({ ...z, kazanc: 0.83, pan: 0.3, ...x })), f = (_: number, n: number, c: number): number => Math.sin(n * 0.031 + c);
    const eski = g(k(mono), { izler: iz({ mono: 1 }) }), yeni = g(k(1), { izler: iz({ mono }) });
    expect(Buffer.compare(Buffer.from(hepsi(yeni, 0, 2000, [512], oku(yeni, f)).buffer), Buffer.from(hepsi(eski, 0, 2000, [700], oku(eski, f)).buffer))).toBe(0);
  });
  test('düzey, pan, sustur, solo, ana çıkış', () => {
    const k = [klip({ kazanc: 0.5 }), klip({ kaynak: 'b', iz: 1 })], iz = (a: object, b: object): MiksGoruntusu => g(k, { izler: [{ ...g([]).izler[0]!, ...a }, { ...g([]).izler[1]!, ...b }], anaKazanc: 2 });
    const bir = 1 / 2 ** 20;
    expect([...hepsi(iz({}, { sustur: true }), 0, 1, [1])]).toEqual([bir, bir]);
    expect([...hepsi(iz({ solo: true }, {}), 0, 1, [1])]).toEqual([bir, bir]);
    expect([...hepsi(iz({ solo: true, sustur: true }, {}), 0, 1, [1])]).toEqual([0, 0]);
    expect([...hepsi(iz({ sustur: true }, { pan: 1 }), 0, 1, [1])]).toEqual([0, -2 * bir]);
    expect([...hepsi(iz({ sustur: true }, { pan: -0.5 }), 0, 1, [1])]).toEqual([2 * bir, -bir]);
  });
  test('binen klipte yalnız üstteki duyulur; geçişte toplam ağırlık 1 kalır', () => {
    const bir: KaynakOku = (_k, _b, n) => new Float32Array(n).fill(1);
    const c = hepsi(g([klip({ uzunluk: 1000 }), klip({ bas: 400, uzunluk: 200, kat: 1, girisFade: 50, cikisFade: 50, girisCapraz: true, cikisCapraz: true })]), 0, 1000, [128], bir);
    for (let n = 0; n < 1000; n++) expect(Math.abs(c[2 * n]! - 1)).toBeLessThan(1e-6);
    const ust = hepsi(g([klip({ uzunluk: 1000, kazanc: 0.25 }), klip({ bas: 400, uzunluk: 200, kat: 1 })]), 0, 1000, [100], bir);
    expect([ust[2 * 399], ust[2 * 400], ust[2 * 599], ust[2 * 600]]).toEqual([0.25, 1, 1, 0.25]);
  });
  test('yumuşak giriş ve çıkış alttaki klibi açmaz, sessizden açılıp sessize iner; çapraz olan kenar açar', () => {
    const bir: KaynakOku = (k, _b, n) => new Float32Array(n * 2).fill(k === 0 ? 1 : 0), ust = (ek: Partial<MiksKlibi>) => hepsi(g([klip({}), klip({ kaynak: 'b', bas: 300, uzunluk: 600, kat: 1, girisFade: 200, cikisFade: 200, ...ek })]), 0, 1000, [77], bir);
    const s = ust({}); for (let n = 0; n < 1000; n++) expect(s[2 * n]).toBe(n < 300 || n >= 900 ? 1 : 0);
    const giris = ust({ girisCapraz: true }), cikis = ust({ cikisCapraz: true }); expect([giris[600]! > 0.99, giris[2 * 899], cikis[600], cikis[2 * 899]! > 0.99]).toEqual([true, 0, 0, true]);
    const yalniz = hepsi(g([klip({ girisFade: 200, cikisFade: 200 })]), 0, 1000, [77], () => null), tek = (x: object) => hepsi(g([klip({ girisFade: 200, cikisFade: 200, ...x })]), 0, 1000, [77]); expect(yalniz.every(x => x === 0)).toBe(true); expect(tek({})).toEqual(tek({ girisCapraz: true, cikisCapraz: true }));
    const imza = (x: object): string => izBilgisi(g([klip({ girisFade: 9, ...x })]), 0)!.imza; expect(new Set([imza({}), imza({ girisCapraz: true }), imza({ cikisCapraz: true })]).size).toBe(3); expect(imza({ girisCapraz: false })).toBe(imza({}));
  });
  test('fade uçları: ilk ve son örnek sıfıra yakın, tepe 1', () => {
    const bir: KaynakOku = (_k, _b, n) => new Float32Array(n).fill(1);
    const c = hepsi(g([klip({ uzunluk: 1000, girisFade: 100, cikisFade: 100 })]), 0, 1000, [1000], bir);
    expect(c[0]).toBeLessThan(1e-3); expect(c[2 * 999]).toBeCloseTo(c[0]!, 7); expect(c[2 * 500]).toBe(1);
    for (let n = 1; n < 100; n++) expect(c[2 * n]!).toBeGreaterThan(c[2 * n - 2]!);
  });
  test('verisi hazır olmayan klip sessizdir, öteki sürer; ölçer en büyüğü tutar', () => {
    const gg = g([klip({}), klip({ kaynak: 'b', iz: 1 })]), o = oku(gg), olcer = new Float32Array(4), c = new Float32Array(20);
    karistir(gg, 0, 10, (k, b, n) => k === 0 ? null : o(k, b, n), c, olcer);
    expect(c[0]).toBe(1 / 2 ** 20); expect(olcer[0]).toBe(0); expect(olcer[1]).toBe(Math.fround(10 / 2 ** 20)); expect(olcer[3]).toBe(Math.fround(10 / 2 ** 20));
  });
  test('5.1 kaynak: LFE katılmaz, orta iki yana iner', () => {
    const gg = g([klip({ kaynak: 'k' })], { kaynaklar: [{ id: 'k', yol: 'k', oran: 48000, kanal: 6, kare: 1000 }] });
    const c = new Float32Array(2);
    karistir(gg, 0, 1, () => new Float32Array([0, 0, 1, 1, 0, 0]), c);
    expect(c[0]).toBeCloseTo(Math.SQRT1_2, 6); expect(c[1]).toBeCloseTo(Math.SQRT1_2, 6);
  });
  test('44,1 kHz kaynak 48 kHz projede: sinüs hatası < -100 dB, bölünen klip aynı sesi verir', () => {
    const kay = [{ id: 'a', yol: 'a', oran: 44100, kanal: 1, kare: 441000 }], f = 997;
    const sin: (gg: MiksGoruntusu) => KaynakOku = gg => oku(gg, (_k, n) => 0.5 * Math.sin(2 * Math.PI * f * n / 44100));
    const tek = g([klip({ uzunluk: 40000 })], { kaynaklar: kay }), a = hepsi(tek, 0, 40000, [512], sin(tek));
    let enCok = 0;
    for (let n = 200; n < 39800; n++) enCok = Math.max(enCok, Math.abs(a[2 * n]! - 0.5 * Math.sin(2 * Math.PI * f * n / 48000)));
    expect(20 * Math.log10(enCok / 0.5)).toBeLessThan(-100);
    const x = 12345, iki = g([klip({ uzunluk: x }), klip({ bas: x, uzunluk: 40000 - x, kaynakBas: x * 44100 / 48000 })], { kaynaklar: kay });
    expect(Buffer.compare(Buffer.from(hepsi(iki, 0, 40000, [777], sin(iki)).buffer), Buffer.from(a.buffer))).toBe(0);
  });
  test('önden okuma aralığı, karıştırıcının okuduğu her yeri kapsar', () => {
    const gg = g([klip({ kaynakBas: 100, uzunluk: 30000 }), klip({ kaynak: 'c', iz: 1, bas: 500, uzunluk: 20000, kaynakBas: 3.25 })], { kaynaklar: [...g([]).kaynaklar, { id: 'c', yol: 'c', oran: 44100, kanal: 1, kare: 100000 }] });
    const aralik = new Map<number, [number, number]>();
    gerekenler(gg, 1000, 5000, (k, b, s) => { const e = aralik.get(k); aralik.set(k, e ? [Math.min(e[0], b), Math.max(e[1], s)] : [b, s]); });
    const o = oku(gg);
    for (let n = 1000; n < 5000; n += 250) karistir(gg, n, 250, (k, b, kare) => { const a = aralik.get(k)!; expect(b).toBeGreaterThanOrEqual(a[0]); expect(b + kare).toBeLessThanOrEqual(a[1]); return o(k, b, kare); }, new Float32Array(500));
  });
});

describe('akış oran çevirici', () => {
  test('parça boyundan bağımsız, boy ve yer doğru', () => {
    for (const [k, h] of [[44100, 48000], [48000, 44100], [22050, 48000], [96000, 48000], [48000, 48000]] as const) {
      const n = 30000, v = Float32Array.from({ length: n * 2 }, (_, i) => Math.sin((i >> 1) * 2 * Math.PI * 500 / k) * (i % 2 ? -0.5 : 0.5));
      const kos = (boy: number): Float32Array => {
        const c = new AkisCevirici(2, k, h), l: Float32Array[] = [];
        for (let i = 0; i < n; i += boy) l.push(c.ekle(v.slice(i * 2, Math.min(n, i + boy) * 2)));
        l.push(c.son());
        const t = new Float32Array(l.reduce((s, x) => s + x.length, 0));
        let y = 0; for (const x of l) { t.set(x, y); y += x.length; }
        return t;
      };
      const a = kos(n), b = kos(1024), d = kos(77);
      expect(a.length / 2).toBe(Math.ceil(n * h / k));
      expect(Buffer.compare(Buffer.from(a.buffer), Buffer.from(b.buffer))).toBe(0);
      expect(Buffer.compare(Buffer.from(a.buffer), Buffer.from(d.buffer))).toBe(0);
      let e = 0;
      for (let i = 300; i < a.length / 2 - 300; i++) e = Math.max(e, Math.abs(a[2 * i]! - 0.5 * Math.sin(i * 2 * Math.PI * 500 / h)));
      expect(e).toBeLessThan(1e-5);
    }
  });
});
