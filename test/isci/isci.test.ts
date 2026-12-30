import fs from 'node:fs';
import path from 'node:path';
import { afterAll, describe, expect, test } from 'vitest';
import { DERTLER, type GuzelAyar, type IslemAdimi, type SesCozumu } from '../../src/ortak/sozlesme.ts';
import { duzeyKazanci, grupYuksekligi, guzelPlani, HAZIR_DERTLER, sesOnerisi } from '../../src/cekirdek/guzelPlan.ts';
import { WavDosya } from '../../src/cekirdek/wavDosya.ts';
import { Iptal } from '../../src/isci/akis.ts';
import { cozumle } from '../../src/isci/cozumle.ts';
import { isle } from '../../src/isci/isle.ts';
import { Efektler } from '../../src/motor/efekt.ts';
import { gecici, ozet, temizle, wavYap } from '../cekirdek/uretec.ts';
import { konusma } from './konusma.ts';

const URUN = path.resolve(import.meta.dirname, '../../dist/yerel/resona-efekt.node'), kok = gecici('isci'), hic = new AbortController().signal, HEPSI = [...HAZIR_DERTLER];
afterAll(() => { temizle(kok); });
let no = 0;
const yaz = (x: Float32Array, oran = 48000, kanal = 1): string => { const y = path.join(kok, `k${no++}.wav`); fs.writeFileSync(y, wavYap(x, oran, kanal, 'f32')); return y; };
const coz = async (y: string): Promise<SesCozumu> => { const w = await WavDosya.ac(y); try { return await cozumle(w, hic); } finally { w.kapat(); } };
const oku = async (y: string): Promise<Float32Array> => { const w = await WavDosya.ac(y); try { return w.oku(0, w.bilgi.kare); } finally { w.kapat(); } };
const ayar = (dertler: string[], guc = 50, duzey = true): GuzelAyar => ({ dertler, guc, duzey });
const plan = (c: SesCozumu, a: GuzelAyar): IslemAdimi[] => { const lufs = grupYuksekligi([c]); return guzelPlani(a, c, { lufs, duzeyDb: duzeyKazanci(lufs), ornek: null }).adimlar; };
const adlar = (l: IslemAdimi[]): string[] => l.map(x => x.efekt);

const temiz = yaz(konusma(12)), gurultulu = yaz(konusma(12, { gurultu: 0.004 })), patlak = yaz(konusma(12, { patlama: [2.3, 4.7, 7.1, 9.5] }));

test('çözümleme: düzey, gürültü farkı, sessiz yer, temel ses', async () => {
  const c = await coz(temiz), g = await coz(gurultulu);
  expect(c.temelHz).toBeGreaterThan(120); expect(c.temelHz).toBeLessThan(140);
  expect(c.sesli).toBeGreaterThan(0.6); expect(c.konusmaDb! - c.gurultuDb!).toBeGreaterThan(50);
  expect(g.konusmaDb! - g.gurultuDb!).toBeLessThan(40); expect(g.sessizlikler.length).toBeGreaterThan(2);
  for (const s of g.sessizlikler) expect((s.bas / 48000) % 2.4).toBeGreaterThan(1.6);
  expect(Math.abs(grupYuksekligi([c])! - c.lufs!)).toBeLessThan(0.1);
});
test('yükseklik: 997 Hz sinüs, tek kanal iki hoparlörden duyulur sayılır', async () => {
  for (const oran of [44100, 48000, 96000]) {
    const x = Float32Array.from({ length: oran * 3 }, (_, i) => 0.1 * Math.sin(2 * Math.PI * 997 * i / oran)), s = new Float32Array(x.length * 2);
    x.forEach((v, i) => { s[i * 2] = v; s[i * 2 + 1] = v; });
    expect(Math.abs((await coz(yaz(x, oran))).lufs! + 20)).toBeLessThan(0.1); expect(Math.abs((await coz(yaz(s, oran, 2))).lufs! + 20)).toBeLessThan(0.1);
    s.forEach((_, i) => { if (i % 2) s[i] = 0; }); expect(Math.abs((await coz(yaz(s, oran, 2))).lufs! + 23.01)).toBeLessThan(0.1);
  }
});
test('öneri: belirgin derdi söyler, sorun yoksa dokunmaz, az konuşmada söylemez', async () => {
  expect(sesOnerisi([await coz(temiz)])).toMatchObject({ dertler: [], emin: true });
  expect(sesOnerisi([await coz(gurultulu)])).toMatchObject({ dertler: ['roket'], emin: true });
  expect(sesOnerisi([await coz(patlak)])).toMatchObject({ dertler: ['ufleme'], emin: true });
  expect(sesOnerisi([await coz(yaz(konusma(2)))])).toMatchObject({ dertler: [], emin: false });
  expect(sesOnerisi([await coz(yaz(new Float32Array(96000)))])).toMatchObject({ dertler: [], emin: false });
  const kirpik = konusma(12, { duzey: 0.4 }).map(v => Math.max(-0.45, Math.min(0.45, v))), c = await coz(yaz(kirpik));
  expect(c.kirpik).toBeGreaterThan(3); expect(sesOnerisi([c]).ileti).toContain('patlamış');
});
test('plan: güç 0 boş, sıra ve tekrar önemsiz, her adım en çok bir kez, eldeki sesin ayarları', async () => {
  const g = await coz(gurultulu), t = await coz(temiz);
  expect(plan(g, ayar(HEPSI, 0, false))).toEqual([]); expect(plan(g, ayar([], 80, false))).toEqual([]);
  expect(adlar(plan(g, ayar(HEPSI, 0)))).toEqual(expect.arrayContaining(['kazanc'])); expect(adlar(plan(g, ayar(HEPSI, 0))).every(x => x === 'kazanc' || x === 'limiter')).toBe(true);
  expect(plan(g, ayar(HEPSI))).toEqual(plan(g, ayar([...HEPSI, ...HEPSI].reverse())));
  const l = adlar(plan(g, ayar(HEPSI, 100))); expect(new Set(l).size).toBe(l.length);
  expect(adlar(plan(t, ayar(['roket'])))).not.toContain('gurultu-azalt'); expect(adlar(plan(t, ayar(['ufleme'])))).not.toContain('patlama-gider');
  expect(plan({ ...g, sessizlikler: [] }, ayar(['roket'])).some(x => x.efekt === 'gurultu-azalt')).toBe(false);
  expect(plan({ ...g, sesli: 0.1 }, ayar(['roket'], 100)).find(x => x.efekt === 'gurultu-azalt')!.ayar['azaltma']).toBe(6);
  expect(plan({ ...g, temelHz: 88 }, ayar(['roket'], 100)).find(x => x.efekt === 'klasik-suzgec')!.ayar['frekans']).toBe(66);
  const SIRA = ['kirpik-onar', 'patlama-gider', 'citirti-temizle', 'klasik-suzgec', 'tini-centik', 'gurultu-azalt', 'yanki-azalt', 'gurultu-kapisi', 'kazanc', 'dengele', 'egri-eq', 's-yumusat', 'kompresor', 'limiter'], yerler = l.map(x => SIRA.indexOf(x));
  expect(yerler).not.toContain(-1); expect([...yerler].sort((a, b) => a - b)).toEqual(yerler);
  expect(HAZIR_DERTLER.every(d => DERTLER.some(x => x.kimlik === d))).toBe(true);
});
test('sessiz yeri olmayan kayıt örneği aynı oyuncunun başka kaydından alır', async () => {
  const g = await coz(gurultulu), y = guzelPlani(ayar(['roket']), { ...g, sessizlikler: [] }, { lufs: g.lufs, duzeyDb: 0, ornek: { kaynak: 'baska', cozum: g } });
  expect(y.ornek).toBe('baska'); expect(y.adimlar.find(x => x.efekt === 'gurultu-azalt')!.ogren).toEqual(g.sessizlikler);
});

describe.skipIf(!fs.existsSync(URUN))('işleme', () => {
  const e = fs.existsSync(URUN) ? new Efektler(URUN) : null!;
  const yap = async (kaynak: string, adimlar: IslemAdimi[], parca?: number): Promise<{ x: Float32Array; hedef: string; lufs: number | null }> => { const hedef = path.join(kok, `c${no++}.wav`), d = await isle(e, { kaynak, hedef, adimlar, ornek: null }, hic, () => {}, parca); expect(d.sha256).toBe(ozet(fs.readFileSync(hedef))); expect(d.boy).toBe(fs.statSync(hedef).size); return { x: await oku(hedef), hedef, lufs: d.lufs }; };
  test('adımsız çıktı bit bit aynı, ham dosya değişmez', async () => {
    const once = ozet(fs.readFileSync(gurultulu)), y = await yap(gurultulu, []);
    expect(y.x).toEqual(await oku(gurultulu)); await yap(gurultulu, plan(await coz(gurultulu), ayar(HEPSI, 100)));
    expect(ozet(fs.readFileSync(gurultulu))).toBe(once); expect(fs.statSync(y.hedef).mode & 0o200).toBe(0);
  });
  test('blok boyu sonucu değiştirmez', async () => {
    const a = plan(await coz(gurultulu), ayar(HEPSI, 80)), b = await yap(gurultulu, a);
    for (const p of [777, 48000]) expect((await yap(gurultulu, a, p)).x).toEqual(b.x);
  });
  test('gürültü iner, konuşma kalır; düzey tutar', async () => {
    const c = await coz(gurultulu), y = await yap(gurultulu, plan(c, ayar(['roket']))), s = await coz(y.hedef);
    expect((s.konusmaDb! - s.gurultuDb!) - (c.konusmaDb! - c.gurultuDb!)).toBeGreaterThan(8); expect(Math.abs(y.lufs! + 23)).toBeLessThan(0.5);
  });
  test('patlama gider, başka yer değişmez', async () => {
    const x = await oku(patlak), y = (await yap(patlak, [{ efekt: 'patlama-gider', ayar: { azaltma: 24 }, karisim: 1 }])).x, yer = (sn: number, uz: number, z: Float32Array): number => Math.max(...z.subarray(sn * 48000, (sn + uz) * 48000).map(Math.abs));
    for (const p of [2.3, 4.7, 7.1, 9.5]) expect(yer(p, 0.06, y)).toBeLessThan(0.5 * yer(p, 0.06, x));
    for (const [a, b] of [[0, 2], [2.6, 4.4], [5, 6.8], [9.9, 12]] as const) expect(y.subarray(a * 48000, b * 48000)).toEqual(x.subarray(a * 48000, b * 48000));
  });
  test('stereo: kanalların oranı korunur', async () => {
    const x = await oku(gurultulu), s = new Float32Array(x.length * 2);
    x.forEach((v, i) => { s[i * 2] = v; s[i * 2 + 1] = v / 2; });
    const k = yaz(s, 48000, 2), y = (await yap(k, plan(await coz(k), ayar(HEPSI, 100)))).x;
    let fark = 0;
    for (let i = 0; i < y.length; i += 2) fark = Math.max(fark, Math.abs(y[i]! / 2 - y[i + 1]!));
    expect(fark).toBeLessThan(1e-5);
  });
  test('iptal ve hata: yarım dosya kalmaz', async () => {
    const c = new AbortController(), h = path.join(kok, 'iptal.wav'), a = plan(await coz(gurultulu), ayar(HEPSI, 100));
    await expect(isle(e, { kaynak: gurultulu, hedef: h, adimlar: a, ornek: null }, c.signal, () => c.abort(), 4096)).rejects.toThrow();
    const d = new AbortController(); d.abort(); await expect(cozumle(await WavDosya.ac(gurultulu), d.signal)).rejects.toBeInstanceOf(Iptal);
    await expect(isle(e, { kaynak: gurultulu, hedef: h, adimlar: [{ efekt: 'yok', ayar: {}, karisim: 1 }], ornek: null }, hic)).rejects.toThrow();
    expect(fs.readdirSync(kok).filter(x => x.startsWith('iptal'))).toEqual([]);
  });
});

test('düzey: temiz seste Roket öteki derdin dengesini kısmaz; gürültülüde kısar ve söyler', async () => {
  const t = await coz(temiz), g = await coz(gurultulu), bak = (c: SesCozumu, d: string[], guc = 50) => guzelPlani(ayar(d, guc, false), c, { lufs: c.lufs, duzeyDb: 0, ornek: null }), denge = (l: IslemAdimi[]): IslemAdimi[] => l.filter(x => x.efekt === 'kompresor' || x.efekt === 'dengele');
  expect(denge(bak(t, ['fisilti', 'roket']).adimlar)).toEqual(denge(bak(t, ['fisilti']).adimlar)); expect(bak(t, ['fisilti', 'roket']).notlar).toEqual(['Ses zaten temiz, gürültü azaltma atlandı.']);
  expect(denge(bak(g, ['fisilti', 'roket']).adimlar).map(x => [x.ayar['oran'], x.ayar['enCok']])).toEqual([[0.5, 2], [1.5, undefined]]); expect(bak(g, ['fisilti', 'roket']).notlar).toEqual(['Arkadaki gürültü yükselmesin diye düzey dengeleme hafif tutuldu.']);
  for (const d of [['roket'], ['iyi', 'roket']]) expect(bak(g, d).notlar).toEqual([]);
});
describe.skipIf(!fs.existsSync(URUN))('mikste duyulan', () => {
  const e = fs.existsSync(URUN) ? new Efektler(URUN) : null!, isler = async (y: string, adimlar: IslemAdimi[]): Promise<Float32Array> => { const hedef = path.join(kok, `m${no++}.wav`); await isle(e, { kaynak: y, hedef, adimlar, ornek: null }, hic); return oku(hedef); };
  const ciftle = (x: Float32Array, k = 1): Float32Array => { const s = new Float32Array(x.length * 2); x.forEach((v, i) => { s[i * 2] = s[i * 2 + 1] = v * k; }); return s; }, tepe = (x: Float32Array): number => 20 * Math.log10(x.reduce((a, v) => Math.max(a, Math.abs(v)), 0));
  test.each([-3, 0, -6] as const)('mono ve stereo ses aynı düzeyde duyulur (pan yasası %i)', async yasa => {
    const x = konusma(12, { gurultu: 0.004 }), l: number[] = [];
    for (const [y, kanal] of [[yaz(x), 1], [yaz(ciftle(x, 0.4), 48000, 2), 2]] as const) {
      const c = await coz(y), lufs = grupYuksekligi([c]), s = await isler(y, guzelPlani(ayar(['roket']), c, { lufs, duzeyDb: duzeyKazanci(grupYuksekligi([c], yasa)), ornek: null, panYasasi: yasa }).adimlar);
      l.push((await coz(yaz(kanal === 1 ? ciftle(s, 10 ** (yasa / 20)) : s, 48000, 2))).lufs!);
    }
    for (const v of l) expect(Math.abs(v + 23)).toBeLessThan(0.5);
  });
  test('tepesi yüksek ses: hiçbir seçim sesi tavanın üstüne çıkarmaz', async () => {
    const x = konusma(12, { gurultu: 0.004, f0: 95 }), en = x.reduce((a, v) => Math.max(a, Math.abs(v)), 0), y = yaz(x.map(v => v / en * 0.98)), c = await coz(y);
    for (const d of [['ufleme'], ['roket'], ['ufleme', 'roket'], ['iyi']]) expect(tepe(await isler(y, guzelPlani(ayar(d, 50, false), c, { lufs: c.lufs, duzeyDb: 0, ornek: null }).adimlar))).toBeLessThan(-0.9);
  });
});

test('tamamen boş kayıt: hiçbir adım yok, boş olduğu söylenir', async () => {
  const bos = await coz(yaz(new Float32Array(48000 * 4))), dolu = await coz(temiz);
  expect(bos.tepeDb).toBeNull();
  for (const d of [['roket', 'idare'], ['fisilti'], ['ufleme'], []] as string[][]) expect(guzelPlani(ayar(d, 50, true), bos, { lufs: dolu.lufs, duzeyDb: 4, ornek: { kaynak: 'a', cozum: dolu } })).toEqual({ adimlar: [], ornek: null, notlar: ['Kayıt boş, içinde hiç ses yok.'] });
});
