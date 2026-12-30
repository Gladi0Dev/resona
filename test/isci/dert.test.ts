import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import type { IslemAdimi, SesCozumu } from '../../src/ortak/sozlesme.ts';
import { duzeyKazanci, grupOzeti, grupYuksekligi, guzelPlani, HAZIR_DERTLER, renkEgrisi, sesOnerisi, type GuzelPlani, type PlanGrubu } from '../../src/cekirdek/guzelPlan.ts';
import { WavDosya } from '../../src/cekirdek/wavDosya.ts';
import { cozumle } from '../../src/isci/cozumle.ts';
import { isle } from '../../src/isci/isle.ts';
import { kirpikOzeti, Tavan } from '../../src/isci/kirpik.ts';
import { bantGecir, Suzgec } from '../../src/isci/suzgec.ts';
import { sonumler } from '../../src/isci/yanki.ts';
import { Efektler } from '../../src/motor/efekt.ts';
import { gecici, ozet, temizle, wavYap } from '../cekirdek/uretec.ts';
import { kirp, konusma, oda, rastgele } from './konusma.ts';

const URUN = path.resolve(import.meta.dirname, '../../dist/yerel/resona-efekt.node'), kok = gecici('dert'), hic = new AbortController().signal, SN = 48000;
afterAll(() => { temizle(kok); });
let no = 0;
const yaz = (x: Float32Array, oran = SN, kanal = 1): string => { const y = path.join(kok, `k${no++}.wav`); fs.writeFileSync(y, wavYap(x, oran, kanal, 'f32')); return y; };
const coz = async (y: string): Promise<SesCozumu> => { const w = await WavDosya.ac(y); try { return await cozumle(w, hic); } finally { w.kapat(); } };
const cozum = (x: Float32Array, oran = SN): Promise<SesCozumu> => coz(yaz(x, oran));
const oku = async (y: string): Promise<Float32Array> => { const w = await WavDosya.ac(y); try { return w.oku(0, w.bilgi.kare); } finally { w.kapat(); } };
const plan = (c: SesCozumu, dertler: string[], guc = 50, duzey = false, ek: Partial<PlanGrubu> = {}): GuzelPlani => { const lufs = grupYuksekligi([c]); return guzelPlani({ dertler, guc, duzey }, c, { lufs, duzeyDb: duzeyKazanci(lufs), ornek: null, ...ek }); };
const adim = (p: GuzelPlani, ad: string): IslemAdimi | undefined => p.adimlar.find(x => x.efekt === ad);
const guc = (x: ArrayLike<number>, a = 0, b = x.length): number => { let t = 0; for (let i = a; i < b; i++) t += x[i]! * x[i]!; return 10 * Math.log10(t / (b - a) + 1e-20); };
const tonDb = (x: Float32Array, hz: number, a: number, b: number): number => { let s = 0, c = 0; for (let i = a; i < b; i++) { const w = 2 * Math.PI * hz * i / SN; s += x[i]! * Math.sin(w); c += x[i]! * Math.cos(w); } return 10 * Math.log10((s * s + c * c) * 2 / (b - a) ** 2 + 1e-20); };
const telefon = (hz: number): number => hz < 350 ? -25 : hz < 700 ? -8 : hz < 1400 ? 7 : hz > 3800 ? -45 : 0;
const dizi = (x: Float32Array, k: number): Float32Array => { const c = new Float32Array(x.length * 2); x.forEach((v, i) => { c[i * 2] = v; c[i * 2 + 1] = v * k; }); return c; };

const temiz = konusma(12), oteyen = konusma(12, { f0: 120, otme: { hz: 118.7, genlik: 0.003 } }), yankili = oda(temiz, 0.8), keskin = konusma(12, { s: 1.8 }), dolu = konusma(12, { duzey: 0.4 }), patlak = kirp(dolu, 0.6), kotu = konusma(12, { renk: telefon });

test('öneri: beş dert bulunur, temiz seste hiçbiri söylenmez', async () => {
  for (const [x, d] of [[oteyen, 'vizilti'], [yankili, 'banyo'], [keskin, 'yilan'], [patlak, 'kirmizi'], [kotu, 'teneke']] as const) expect(sesOnerisi([await cozum(x)]), d).toMatchObject({ dertler: [d], emin: true });
  for (const f0 of [90, 130, 210, 300]) expect(sesOnerisi([await cozum(konusma(12, { f0 }))])).toMatchObject({ dertler: [], emin: true, ileti: 'Belirgin bir sorun bulamadım.' });
});
test('öneri: hafif derdi "emin değilim" diye söyler, tek kötü kayıt herkese yüklenmez', async () => {
  const t = await cozum(temiz), hafif = sesOnerisi([await cozum(konusma(12, { otme: { hz: 1000, genlik: 0.0006 } }))]);
  expect(hafif).toMatchObject({ dertler: ['vizilti'], emin: false }); expect(hafif.ileti).toMatch(/^Emin değilim\./);
  expect(sesOnerisi([t, t, t, await cozum(oteyen)]).dertler).toEqual([]);
  expect(sesOnerisi([await cozum(kirp(konusma(12, { duzey: 0.8 }), 0.3))]).ileti).toContain('yeniden kaydet');
});
test('tını: yerini kendisi bulur, konuşmanın kendi sesini tını sanmaz', async () => {
  const o = await cozum(oteyen);
  expect(Math.abs(o.tinilar[0]!.hz - 118.7)).toBeLessThan(0.2); expect(o.tinilar).toHaveLength(1);
  expect((await cozum(temiz)).tinilar).toEqual([]); expect((await cozum(konusma(12, { gurultu: 0.004 }))).tinilar).toEqual([]);
  const p96 = await cozum(konusma(8, { oran: 96000, otme: { hz: 1000, genlik: 0.003 } }), 96000); expect(Math.abs(p96.tinilar[0]!.hz - 1000)).toBeLessThan(0.3);
});
test('kendini kapatan adımlar: derdi olmayan seste adım yok, neden söylenir', async () => {
  const t = await cozum(temiz);
  for (const [d, ad, not] of [['kirmizi', 'kirpik-onar', 'Patlamış yer bulunamadı'], ['banyo', 'yanki-azalt', 'Belirgin bir yankı bulunamadı'], ['vizilti', 'tini-centik', 'Sürekli öten bir ses bulunamadı']] as const) { const p = plan(t, [d], 100); expect(adim(p, ad)).toBeUndefined(); expect(p.notlar.join(' ')).toContain(not); }
  expect(plan({ ...t, sonum: [], sonumKisa: [] }, ['banyo']).notlar.join(' ')).toContain('Yankı ölçülemedi');
  expect(plan({ ...t, tiniPencere: 0 }, ['vizilti']).notlar.join(' ')).toContain('vızıltı aranamadı');
});
test('dürüst notlar: uzun patlama, ağır yankı, dar mikrofon, yankıda dengeleme', async () => {
  const uzun = await cozum(kirp(konusma(12, { duzey: 0.8 }), 0.3)), y = await cozum(yankili), k = await cozum(konusma(12, { renk: hz => telefon(hz) - (hz > 5000 ? 60 : 0) }));
  expect(uzun.kirpikAsan).toBeGreaterThan(0); expect(plan(uzun, ['kirmizi']).notlar.join(' ')).toContain('baştan sona patlamış, tam düzelmez'); expect(plan({ ...uzun, kirpik: 20 }, ['kirmizi']).notlar.join(' ')).toContain('onlar düzelmez');
  expect(plan(await cozum(oda(temiz, 1.4)), ['banyo']).notlar.join(' ')).toContain('yalnız azalır');
  const p = plan(y, ['banyo', 'fisilti'], 100); expect(adim(p, 'dengele')).toBeUndefined(); expect(p.notlar.join(' ')).toContain('Yankı yükselmesin'); expect(adim(p, 'kompresor')!.ayar['oran']).toBeLessThanOrEqual(1.5);
  expect(k.bantHz).toBeLessThan(8000); expect(plan(k, ['teneke']).notlar.join(' ')).toContain('geri gelmez');
});
test('aynı oyuncunun kısa kaydı yankıyı, rengi ve tınıyı öteki kayıtlardan öğrenir', async () => {
  const y = await cozum(yankili), o = await cozum(oteyen), k = await cozum(kotu), kisa = { ...await cozum(konusma(1)), sonum: [], sonumKisa: [], tiniPencere: 0, tinilar: [] };
  expect(adim(plan(kisa, ['banyo'], 50, false, grupOzeti([kisa, y])), 'yanki-azalt')!.ayar['sonum']).toBe(adim(plan(y, ['banyo']), 'yanki-azalt')!.ayar['sonum']);
  expect(adim(plan(kisa, ['vizilti'], 50, false, grupOzeti([kisa, o])), 'tini-centik')!.tinilar).toEqual(o.tinilar);
  const g = grupOzeti([kisa, k]); expect(adim(plan(kisa, ['teneke'], 50, false, g), 'egri-eq')!.ayar).toEqual(adim(plan(k, ['teneke'], 50, false, g), 'egri-eq')!.ayar);
});
test('ses rengi: sınırı aşmaz, gürültüde kalan bandı yükseltmez, tizi iki kez kısmaz', () => {
  const R = [-6.5, -7.3, -4.8, -11.1, -14.4, -18.8, -21.9], cok = Array<number>(7).fill(40), v = [...R]; v[6] = -45; v[4] = 0;
  expect(renkEgrisi(R, cok, 120, 1, 8)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  const e = renkEgrisi(v, cok, 120, 1, 8)!; expect(e[6]).toBe(8); expect(e[4]).toBe(-8); expect(e.filter(x => x)).toHaveLength(2);
  expect(renkEgrisi(v, [40, 40, 40, 40, 40, 40, 5], 120, 1, 8)![6]).toBe(0); expect(renkEgrisi(v, [40, 40, 40, 40, 40, 40, 15], 120, 1, 8)![6]).toBe(3);
  expect(renkEgrisi(R.map((x, i) => i ? x : -40), cok, 200, 1, 8)![0]).toBe(0); expect(renkEgrisi(R, Array<number>(7).fill(3), 120, 1, 8)).toBeNull(); expect(renkEgrisi([], [], null, 1, 8)).toBeNull();
});
test('güç arttıkça hiçbir adım zayıflamaz; güç 0 hiçbir dert adımı koymaz', async () => {
  const c = { ...await cozum(kirp(oda(konusma(12, { gurultu: 0.0001, otme: { hz: 1000, genlik: 0.0005 }, s: 1, patlama: [3] }), 0.6), 0.5)) }, bak = (ad: string, k: string, g: number): number => Math.abs(adim(plan(c, [...HAZIR_DERTLER], g), ad)?.ayar[k] ?? 0);
  expect(plan(c, [...HAZIR_DERTLER], 0)).toEqual({ adimlar: [], ornek: null, notlar: [] });
  for (const [ad, k] of [['kirpik-onar', 'buyume'], ['tini-centik', 'derinlik'], ['yanki-azalt', 'azaltma'], ['s-yumusat', 'azaltma'], ['klasik-suzgec', 'frekans']] as const) { const l = [1, 25, 50, 75, 100].map(g => bak(ad, k, g)); expect(l[4], ad).toBeGreaterThan(l[2]!); expect([...l].sort((a, b) => a - b)).toEqual(l); }
});
test('44,1 kHz: beş dakikalık kayıtta ölçüm 48 kHz ile aynı yere bakar', async () => {
  const [a, b] = await Promise.all([48000, 44100].map(async oran => cozum(konusma(300, { oran, renk: telefon, s: 1.2 }), oran))) as [SesCozumu, SesCozumu];
  b.renkFark.forEach((v, i) => expect(Math.abs(v - a.renkFark[i]!), `${i}`).toBeLessThan(2)); b.renk.forEach((v, i) => expect(Math.abs(v - a.renk[i]!), `${i}`).toBeLessThan(1));
  expect(b.bantHz).toBe(Math.min(a.bantHz, 22000)); expect(Math.abs(b.temelHz! - a.temelHz!)).toBeLessThan(1); expect(Math.abs(b.sesli - a.sesli)).toBeLessThan(0.05); expect(Math.abs(b.konusmaSn / a.konusmaSn - 1)).toBeLessThan(0.01);
  expect(Math.abs(b.sTepeDb! - a.sTepeDb!)).toBeLessThan(1); expect(Math.abs(b.sBaskin - a.sBaskin)).toBeLessThan(0.02);
  expect(sesOnerisi([b])).toMatchObject({ dertler: sesOnerisi([a]).dertler, emin: true }); expect(sesOnerisi([b]).dertler).toContain('teneke');
  expect(plan(b, ['teneke']).adimlar.map(x => x.efekt)).toEqual(plan(a, ['teneke']).adimlar.map(x => x.efekt)); expect(adim(plan(b, ['teneke']), 'egri-eq')).toBeDefined();
});
test('nefesli seste dengeleme orta güçte kalır, nedeni söylenir', async () => {
  const c = await cozum(temiz), nefes = { ...c, sesli: 0.5 }, bak = (x: SesCozumu, d: string, g: number): unknown[] => ['dengele', 'kompresor'].map(ad => adim(plan(x, [d], g), ad)?.ayar);
  for (const d of ['fisilti', 'teneke', 'idare', 'iyi']) { expect(bak(nefes, d, 100), d).toEqual(bak(c, d, 50)); expect(bak(nefes, d, 30), d).toEqual(bak(c, d, 30)); expect(bak(c, d, 100), d).not.toEqual(bak(c, d, 50)); }
  expect(plan(nefes, ['fisilti'], 100).notlar.join(' ')).toContain('orta güçte'); expect([...plan(nefes, ['fisilti'], 50).notlar, ...plan(c, ['fisilti'], 100).notlar, ...plan(nefes, ['yilan'], 100).notlar].join(' ')).not.toContain('orta güçte');
});
test('kırpılma özeti: yüz binlerce tepede de hızlı, baştan sona patlak kayıt söylenir', async () => {
  const t = new Tavan(1, 1), r = rastgele(11);
  t.yerler = Array.from({ length: 200_000 }, (_, i) => ({ duzey: 0.99 + r() * 1e-4, bas: i * 50, boy: i === 77 ? 9 : 5, koseli: true }));
  const bas = performance.now(), o = kirpikOzeti(t, SN); expect(performance.now() - bas).toBeLessThan(3000); expect(o).toMatchObject({ sayi: 200_000, enUzun: 9, asan: 0 });
  const c = await cozum(kirp(dolu, 0.12)); expect(c.kirpik / c.konusmaSn).toBeGreaterThan(100); expect(plan(c, ['kirmizi']).notlar.join(' ')).toContain('baştan sona patlamış');
  expect(plan(await cozum(patlak), ['kirmizi']).notlar).toEqual([]);
});
test('sönüm: bilinen odada süreyi bulur', async () => {
  for (const [rt, enAz, enCok] of [[0.5, 0.3, 0.6], [1, 0.6, 1.2]] as const) { const c = await cozum(oda(temiz, rt)), l = (c.sonum.length >= 4 ? c.sonum : c.sonumKisa).toSorted((a, b) => a - b), v = l[Math.round(0.25 * (l.length - 1))]!; expect(v).toBeGreaterThan(enAz); expect(v).toBeLessThan(enCok); }
  expect(sonumler(new Float32Array(400))).toEqual([]); expect(sonumler(new Float32Array(0))).toEqual([]);
});

describe.skipIf(!fs.existsSync(URUN))('işleme', () => {
  const e = fs.existsSync(URUN) ? new Efektler(URUN) : null!;
  const yap = async (kaynak: string, adimlar: IslemAdimi[], parca?: number): Promise<Float32Array> => { const hedef = path.join(kok, `c${no++}.wav`); await isle(e, { kaynak, hedef, adimlar, ornek: null }, hic, () => {}, parca); return oku(hedef); };
  const tek = (efekt: string, ayar: Record<string, number>, ek: Partial<IslemAdimi> = {}): IslemAdimi[] => [{ efekt, ayar, karisim: 1, ...ek }];
  const TINI = { tinilar: [{ hz: 1000, cikinti: 30, duzeyDb: -50 }, { hz: 118.7, cikinti: 30, duzeyDb: -53 }] };
  const HEPSI: [string, Record<string, number>, Partial<IslemAdimi>?][] = [['kirpik-onar', { buyume: 12 }], ['tini-centik', { derinlik: 30 }, TINI], ['yanki-azalt', { azaltma: 12, kat: 0.5, sonum: 0.8 }], ['dengele', { oran: 0.85, enCok: 12 }], ['s-yumusat', { azaltma: 10, esik: -13 }]];

  test('kırpılma: kesilen tepeler gerçeğe yaklaşır, sağlam örnekler bit bit aynı', async () => {
    const y = yaz(patlak), z = await yap(y, tek('kirpik-onar', { buyume: 12 })), hata = (a: Float32Array): number => { let h = 0, n = 0; dolu.forEach((v, i) => { if (Math.abs(v) >= 0.6) { h += (a[i]! - v) ** 2; n++; } }); return 10 * Math.log10(h / n); };
    expect(hata(patlak) - hata(z)).toBeGreaterThan(8);
    expect(z.every((v, i) => Math.abs(patlak[i]!) < 0.6 * 0.985 ? v === patlak[i] : Math.abs(v) >= Math.abs(patlak[i]!))).toBe(true);
    expect(z.reduce((a, v) => Math.max(a, Math.abs(v)), 0)).toBeLessThanOrEqual(0.6 * 10 ** (12 / 20) + 1e-6);
    expect(await yap(yaz(temiz), tek('kirpik-onar', { buyume: 12 }))).toEqual(temiz);
  });
  test('kırpılma: zincirin sonu onarımı ezmez, tek sabit kısmayla tavana sığar', async () => {
    const ozgun = dolu.slice(0, 3 * SN), tepe = ozgun.reduce((a, v) => Math.max(a, Math.abs(v)), 0), sdr = (z: Float32Array): number => { let a = 0, b = 0, h = 0, t = 0; ozgun.forEach((v, i) => { a += v * z[i]!; b += z[i]! ** 2; t += v * v; }); ozgun.forEach((v, i) => { h += (v - a / b * z[i]!) ** 2; }); return 10 * Math.log10(t / h); };
    for (const oran of [0.75, 0.5]) {
      const m = tepe * oran, x = kirp(ozgun, m).map(v => v / m * 0.999), y = yaz(x), c = await coz(y);
      for (const g of [50, 100]) {
        const tekBasina = sdr(await yap(y, tek('kirpik-onar', { buyume: g === 50 ? 6 : 12 })));
        for (const duzey of [false, true]) {
          const hedef = path.join(kok, `c${no++}.wav`), d = await isle(e, { kaynak: y, hedef, adimlar: plan(c, ['kirmizi'], g, duzey).adimlar, ornek: null }, hic), son = sdr(await oku(hedef)), ad = `${oran} ${g} ${duzey}`;
          expect(son, ad).toBeGreaterThan(sdr(x) + 2); expect(son, ad).toBeGreaterThan(tekBasina - (g === 50 || oran > 0.5 ? 0.3 : 2)); expect(d.tepeDb!, ad).toBeLessThan(-0.9);
          if (duzey) expect(d.kismaDb, ad).toBe(0); else expect(d.kismaDb, ad).toBeGreaterThan(1);
        }
      }
    }
  });
  test('kırpılma: uzun onarımda ilerleme yürür, vazgeçilince durur', async () => {
    const y = yaz(kirp(dolu, 0.12)), l: number[] = [], k = { kaynak: y, hedef: path.join(kok, `c${no++}.wav`), adimlar: tek('kirpik-onar', { buyume: 6 }), ornek: null }, iptal = new AbortController();
    await expect(isle(e, k, iptal.signal, o => { l.push(o); if (l.length === 500) iptal.abort(); })).rejects.toThrow();
    expect(l.length).toBeLessThan(700); expect(l.toSorted((a, b) => a - b)).toEqual(l); expect(l[0]!).toBeLessThan(0.01); expect(l.at(-1)!).toBeGreaterThan(l[0]!); expect(fs.existsSync(k.hedef)).toBe(false);
  });
  test('patlama: yalnız patlamanın çevresi değişir', async () => {
    const yerler = [3.05, 7.3], x = konusma(12, { patlama: yerler }), y = yaz(x), c = await coz(y), z = await yap(y, plan(c, ['ufleme'], 100).adimlar.filter(a => a.efekt === 'patlama-gider'));
    expect(c.patlama).toBe(2); const fark = z.reduce<number[]>((l, v, i) => { if (v !== x[i]) l.push(i / SN); return l; }, []);
    expect(fark.length).toBeGreaterThan(1000); expect(fark.every(s => yerler.some(p => s > p - 0.06 && s < p + 0.06 + 0.1))).toBe(true);
  });
  test('tını: yakın ötmeler güç arttıkça azalır, geri gelmez', async () => {
    const enerji = (x: Float32Array, l: number[]): number => { let t = 0; const a = Math.round(1.85 * SN), b = Math.round(2.35 * SN); for (let hz = Math.min(...l) - 40; hz <= Math.max(...l) + 40; hz += 2) t += 10 ** (tonDb(x, hz, a, b) / 10); return 10 * Math.log10(t); };
    for (const l of [[1000], [1000, 1012], [1000, 1015], [3000, 2985, 3015], [3000, 2970, 3030]]) {
      const x = konusma(12).map((v, i) => v + l.reduce((t, hz, j) => t + 0.003 * Math.sin(2 * Math.PI * hz * i / SN + j), 0)), y = yaz(x), c = await coz(y), d: number[] = [];
      expect(c.tinilar, l.join()).toHaveLength(l.length);
      for (const g of [25, 50, 100]) d.push(enerji(await yap(y, plan(c, ['vizilti'], g).adimlar.filter(a => a.efekt === 'tini-centik')), l) - enerji(x, l));
      expect(d[0]!, l.join()).toBeLessThan(-5); expect(d[1]!, l.join()).toBeLessThan(d[0]! - 4); expect(d[2]!, l.join()).toBeLessThan(d[1]! - 3);
    }
  });
  test('tını: sessizde kaybolur, aynı yerdeki erkek sesine dokunmaz', async () => {
    const y = yaz(oteyen), c = await coz(y), z = await yap(y, plan(c, ['vizilti'], 100).adimlar.filter(x => x.efekt === 'tini-centik')), sade = konusma(12, { f0: 120 });
    expect(tonDb(z, 118.7, 1.9 * SN, 2.35 * SN) - tonDb(oteyen, 118.7, 1.9 * SN, 2.35 * SN)).toBeLessThan(-15);
    const dar = (x: Float32Array): number => { const s = new Suzgec([bantGecir(120, SN, 2)]), q = s.isle(x, new Float64Array(x.length)); let t = 0, n = 0; for (let i = 0; i < x.length; i++) if (i / SN % 2.4 < 1.6) { t += q[i]! ** 2; n++; } return 10 * Math.log10(t / n); };
    expect(Math.abs(dar(z) - dar(sade))).toBeLessThan(0.2);
  });
  test('yankı: kuyruk iner, söz kalır', async () => {
    const y = yaz(yankili), c = await coz(y), z = await yap(y, plan(c, ['banyo'], 100).adimlar.filter(x => x.efekt === 'yanki-azalt')), bol = (x: Float32Array, a: number, b: number): number => { let t = 0; for (let k = 0; k < 4; k++) t += 10 ** (guc(x, Math.round((k * 2.4 + a) * SN), Math.round((k * 2.4 + b) * SN)) / 10); return 10 * Math.log10(t); };
    expect(bol(z, 1.85, 2.2) - bol(yankili, 1.85, 2.2)).toBeLessThan(-5); expect(bol(z, 0.1, 1.6) - bol(yankili, 0.1, 1.6)).toBeGreaterThan(bol(z, 1.85, 2.2) - bol(yankili, 1.85, 2.2) + 4);
  });
  test('s: keskin yerde 6,5 kHz iner, sessiz harf yokken ses bit bit aynı', async () => {
    const y = yaz(keskin), bant = (x: Float32Array): Float64Array => new Suzgec([bantGecir(6500, SN, 6)]).isle(x, new Float64Array(x.length)), yer = (x: Float32Array): number => guc(bant(x), Math.round(0.53 * SN), Math.round(0.58 * SN)), once = yer(keskin), inis: number[] = [];
    for (const g of [50, 100]) inis.push(yer(await yap(y, plan(await coz(y), ['yilan'], g).adimlar.filter(x => x.efekt === 's-yumusat'))) - once);
    expect(inis[0]!).toBeLessThan(-2); expect(inis[1]!).toBeLessThan(inis[0]! - 1.5); expect(inis[1]!).toBeGreaterThan(-10);
    expect(await yap(yaz(temiz), tek('s-yumusat', { azaltma: 6, esik: -10 }))).toEqual(temiz);
  });
  test('dengeleyici: alçak ve yüksek yer yaklaşır, durakta gürültü öne çıkmaz', async () => {
    const x = konusma(12, { gurultu: 0.0005 }).map((v, i) => v * (i < 4.8 * SN ? 0.2 : 1)), z = await yap(yaz(x), tek('dengele', { oran: 0.85, enCok: 12 })), fark = (q: Float32Array): number => guc(q, 5 * SN, 6 * SN) - guc(q, 0.2 * SN, 1.2 * SN);
    expect(fark(x)).toBeGreaterThan(12); expect(fark(z)).toBeLessThan(fark(x) - 7);
    const acilma = (q: Float32Array): number => guc(q, 9.1 * SN, 9.5 * SN) - guc(q, 7.4 * SN, 8.8 * SN); expect(acilma(z) - acilma(x)).toBeLessThan(1.5);
    expect(Math.abs((await cozum(z)).lufs! - (await cozum(x)).lufs!)).toBeLessThan(1);
  });
  test('gürültü örneği kendinden önceki süzgeçlerden geçer', async () => {
    const x = konusma(12, { gurultu: 0.004 }), y = yaz(x), l = plan(await coz(y), ['roket']).adimlar, kes = l.find(a => a.efekt === 'klasik-suzgec')!, gur = l.find(a => a.efekt === 'gurultu-azalt')!, a = await yap(y, [kes, gur]), b = await yap(y, [gur, kes]);
    expect(guc(a.map((v, i) => v - b[i]!)) - guc(b)).toBeLessThan(-30);
  });
  test.each([[48000, 1], [48000, 2], [96000, 1], [96000, 2]])('blok boyu sonucu değiştirmez, iki kanalın oranı korunur (%i Hz, %i kanal)', async (oran, kanal) => {
    const x = kirp(konusma(3, { oran, duzey: 0.4, gurultu: 0.001, s: 1.5, otme: { hz: 1000, genlik: 0.004 } }), 0.6), y = yaz(kanal === 1 ? x : dizi(x, 0.5), oran, kanal);
    for (const [ad, ayar, ek] of HEPSI) {
      const l = tek(ad, ayar, ek), a = await yap(y, l), kare = a.length / kanal;
      expect(kare).toBe(x.length); expect(a.every(Number.isFinite)).toBe(true); expect(guc(a), ad).toBeGreaterThan(-60);
      for (const p of [128, 1000]) expect(Buffer.compare(Buffer.from((await yap(y, l, p)).buffer), Buffer.from(a.buffer)), `${ad} ${p}`).toBe(0);
      if (kanal === 2 && ad !== 'kirpik-onar') { let f = 0; for (let i = 0; i < a.length; i += 2) f = Math.max(f, Math.abs(a[i]! / 2 - a[i + 1]!)); expect(f, ad).toBeLessThan(1e-6); }
    }
  });
  test('tek örneklik bloklar', async () => {
    const x = konusma(0.4, { duzey: 0.3, s: 1 }), y = yaz(x);
    for (const [ad, ayar, ek] of HEPSI) expect(await yap(y, tek(ad, ayar, ek), 1), ad).toEqual(await yap(y, tek(ad, ayar, ek)));
  });
  test('sessizlik, çok kısık ses ve çok kısa dosya: bozuk sayı çıkmaz, boy tutar', async () => {
    const r = rastgele(3), l = [new Float32Array(SN), new Float32Array(SN).map(() => r() * 1e-6), new Float32Array(1).fill(0.5), konusma(0.02), konusma(0.3), new Float32Array(SN).fill(0.4)];
    for (const x of l) { const y = yaz(x), c = await coz(y); for (const a of [...HEPSI.map(([ad, ayar, ek]) => tek(ad, ayar, ek)), plan(c, [...HAZIR_DERTLER], 100, true).adimlar]) { const z = await yap(y, a); expect(z.length).toBe(x.length); expect(z.every(Number.isFinite)).toBe(true); } }
    const s = new Float32Array(SN); for (const [ad, ayar, ek] of HEPSI) expect(await yap(yaz(s), tek(ad, ayar, ek))).toEqual(s);
  });
  test('zincir: her dert tek başına ve hepsi birlikte düzeyi ve tavanı tutar, ham dosya değişmez', async () => {
    const x = kirp(konusma(12, { duzey: 0.4, gurultu: 0.003, s: 1, otme: { hz: 1000, genlik: 0.004 } }), 0.6), y = yaz(x), once = ozet(fs.readFileSync(y)), c = await coz(y);
    for (const d of [...HAZIR_DERTLER.map(v => [v]), [...HAZIR_DERTLER]]) for (const g of [50, 100]) { const z = await yap(y, plan(c, d, g, true).adimlar), s = await cozum(z); expect(Math.abs(s.lufs! + 23), `${d} ${g}`).toBeLessThan(1); expect(s.tepeDb!).toBeLessThan(-2.5); }
    expect(ozet(fs.readFileSync(y))).toBe(once);
  });
  test('yankı ve ses rengi düzeyi kaydırmaz: işlenen ses hedefte kalır, düzey kapalıyken yankı sesi yükseltmez', async () => {
    for (const [x, d] of [[yankili, 'banyo'], [oda(temiz, 0.5), 'banyo'], [kotu, 'teneke'], [kotu, 'idare']] as const) { const y = yaz(x), c = await coz(y); for (const g of [50, 100]) expect(Math.abs((await cozum(await yap(y, plan(c, [d], g, true).adimlar))).lufs! + 23), `${d} ${g}`).toBeLessThan(1); }
    const y = yaz(yankili), c = await coz(y), z = await yap(y, plan(c, ['banyo'], 100).adimlar.filter(a => a.efekt === 'yanki-azalt')); expect((await cozum(z)).lufs!).toBeLessThan(c.lufs!);
  });
  test('aynı oyuncunun alçak ve yüksek kaydı arasındaki fark korunur, güç 0 ile 1 arasında düzey sıçramaz', async () => {
    const y = [temiz.map(v => v * 0.5), temiz].map(x => yaz(x)), c = await Promise.all(y.map(coz)), lufs = grupYuksekligi(c), ek = { lufs, duzeyDb: duzeyKazanci(lufs), ...grupOzeti(c) }, ham = c[1]!.lufs! - c[0]!.lufs!;
    const olc = async (d: string[], g: number): Promise<number[]> => { const l: number[] = []; for (const [i, q] of y.entries()) l.push((await cozum(await yap(q, plan(c[i]!, d, g, true, ek).adimlar))).lufs!); return l; };
    for (const d of ['banyo', 'ufleme', 'roket', 'vizilti', 'yilan', 'kirmizi']) { const z = await olc([d], 50); expect(Math.abs(z[1]! - z[0]! - ham), d).toBeLessThan(0.1); }
    for (const d of [['teneke'], ['fisilti'], [...HAZIR_DERTLER]]) { const s = await olc(d, 0), b = await olc(d, 1); expect(Math.abs(s[1]! - s[0]! - ham)).toBeLessThan(0.1); s.forEach((v, i) => expect(Math.abs(b[i]! - v), d.join()).toBeLessThan(0.5)); }
  });
  test('sıra yanlışsa söyler', async () => {
    await expect(yap(yaz(temiz), [...tek('dengele', { oran: 0.5, enCok: 5 }), ...tek('kirpik-onar', { buyume: 6 })])).rejects.toThrow('başta olmalı');
  });
});
