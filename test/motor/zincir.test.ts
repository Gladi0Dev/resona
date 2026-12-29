import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ornekCoz, ornekKodla } from '../../src/cekirdek/wav.ts';
import type { MiksGoruntusu, ZincirDugumu } from '../../src/ortak/sozlesme.ts';
import { Efektler } from '../../src/motor/efekt.ts';
import { IzKanali, type MiksAkisi } from '../../src/motor/akis.ts';
import { IzZinciri } from '../../src/motor/izZinciri.ts';
import { Okuyucu } from '../../src/motor/okuyucu.ts';
import { aktar, bekle, Duzenek, k, kadar, ornekProje, wavOku, wavYap } from './duzenek.ts';

const URUN = path.resolve(import.meta.dirname, '../../dist/yerel/resona-efekt.node'), VAR = fs.existsSync(URUN), e = VAR ? new Efektler(URUN) : null!, SON = 220000;
const d_ = (kimlik: string, ayar: Record<string, number> = {}, etkin = true): ZincirDugumu => ({ kimlik, ayar, etkin, karisim: 1 });
const SINIR = d_('limiter', { esik: -12, tavan: -12, diz: 0, 'on-bakis': 5 });
const Z0 = [d_('klasik-suzgec', { frekans: 80 }), d_('kompresor', { esik: -30 })], Z1 = [d_('grafik-eq'), d_('yanki', { islak: -10 })];
const zincirli = (g: MiksGoruntusu, z: ZincirDugumu[][], ana: ZincirDugumu[] = []): MiksGoruntusu => ({ ...g, anaZincir: ana, izler: g.izler.map((x, i) => ({ ...x, zincir: z[i] ?? [] })) });
const ayir = (g: MiksGoruntusu, iz: number, x: object): MiksGoruntusu => ({ ...g, surum: g.surum + 1, izler: g.izler.map((m, i) => i === iz ? { ...m, ...x } : m) });
let sira = 0;
async function dosya(g: MiksGoruntusu, son = SON, bit: 16 | 24 | 32 = 32, ef: Efektler | null = e): Promise<{ f: Float32Array; s: Awaited<ReturnType<typeof aktar>> }> {
  const d = new Duzenek(ef), y = path.join(k, `z${++sira}.wav`);
  d.g = g;
  const s = await aktar(d, y, bit, son);
  d.m.kapat();
  expect(s.ileti).toBeUndefined();
  return { f: (await wavOku(y)).f, s };
}
function fark(d: Duzenek, f: Float32Array, bas: number, son: number): number {
  let en = 0;
  for (let n = bas; n < son; n++) { const c = d.a.kareler.get(n)!; en = Math.max(en, Math.abs(c[0] - f[2 * n]!), Math.abs(c[1] - f[2 * n + 1]!)); }
  return en;
}
const sorunlar = (d: Duzenek): unknown[] => d.olaylar.filter(o => o.t === 'eksik' || o.t === 'hata');
async function cal(g: MiksGoruntusu, konum = 0, ufukMs = 40, dongu: [number, number] | null = null, ef: Efektler | null = e): Promise<Duzenek> {
  const d = new Duzenek(ef);
  await d.kur(g);
  d.ver({ t: 'cal', nesil: 1, konum, ufukMs, dongu });
  return d;
}
afterEach(() => { vi.restoreAllMocks(); });

describe.skipIf(!VAR)('iz zinciri', () => {
  test('baştan çalınan ses ile dışa aktarılan bit eşit; ana çıkış zinciriyle de', async () => {
    for (const ana of [[], [SINIR]]) {
      const g = zincirli(ornekProje(), [Z0, Z1], ana), d = await cal(g);
      await d.cek(1, 0, SON); d.kapat();
      const { f } = await dosya(g), ham = (await dosya(ornekProje())).f;
      expect(fark(d, f, 0, SON)).toBe(0); expect(fark(d, ham, 0, SON)).toBeGreaterThan(0.05); expect(sorunlar(d)).toEqual([]);
      if (ana.length) expect(f.reduce((a, x) => Math.max(a, Math.abs(x)), 0)).toBeLessThan(0.8 * 10 ** (-11.95 / 20));
    }
  });
  test('kısma ölçeri: iz kimliğiyle, ölçeri olmayan ve kapalı düğüm null, zincirsiz projede yok', async () => {
    const g = zincirli(ornekProje(), [[...Z0, d_('gurultu-kapisi', {}, false)]]), d = await cal(g);
    await d.cek(1, 0, SON); d.kapat();
    const l = d.olaylar.flatMap(o => o.t === 'olcer' && o.kisma ? [o.kisma] : []);
    expect(l.length).toBeGreaterThan(2);
    for (const x of l) { expect(Object.keys(x)).toEqual([g.izler[0]!.id]); const [s, komp, kapi] = x[g.izler[0]!.id]!; expect([s, kapi]).toEqual([null, null]); expect(komp).toBeLessThanOrEqual(0); }
    expect(Math.min(...l.map(x => x[g.izler[0]!.id]![1]!))).toBeLessThan(-1);
    const b = await cal(ornekProje());
    await b.cek(1, 0, 90000); b.kapat();
    expect(b.olaylar.some(o => o.t === 'olcer' && o.kisma)).toBe(false);
  });
  test('ortadan ve eksi konumdan başlayınca aynı ses, gecikme telafili', async () => {
    const g = zincirli(ornekProje(), [Z0, [d_('grafik-eq')]], [SINIR]), { f } = await dosya(g);
    const d = await cal(g, 90001);
    await d.cek(1, 90001, 150000); d.kapat();
    expect(fark(d, f, 90001, 150000)).toBeLessThan(2e-3);
    const b = await cal(g, -30000);
    await b.cek(1, -30000, 60000); b.kapat();
    expect(fark(b, f, 0, 60000)).toBeLessThan(1e-4);
  });
  test('yalnız ayar değişince geri sarma ve ısınma yok; sonrası yeni ayarın sesi', async () => {
    const g = zincirli(ornekProje(), [Z0, [], Z0], [SINIR]), basla = vi.spyOn(IzZinciri.prototype, 'basla'), d = await cal(g, 0, 2000);
    await kadar(() => d.a.sonuncu >= 90000);
    const once = basla.mock.calls.length;
    d.a.tuket(1, 10000); await bekle(20);
    const yeni = { ...ayir(g, 0, { zincir: [Z0[0]!, d_('kompresor', { esik: -12 })] }), anaZincir: [{ ...SINIR, ayar: { ...SINIR.ayar, tavan: -20, esik: -20 } }] };
    d.ver({ t: 'goruntu', goruntu: yeni });
    await d.cek(1, 10000, SON); d.kapat();
    expect(d.a.yeniden).toBe(0); expect(basla.mock.calls.length).toBe(once); expect(sorunlar(d)).toEqual([]);
    expect(fark(d, (await dosya(g)).f, 0, 90000)).toBe(0);
    expect(fark(d, (await dosya(yeni)).f, 170000, SON)).toBeLessThan(2e-3);
  });
  test('klip değişince yalnız o iz yeniden ısınır, geçiş 256 örnek, kayıtta da 100 ms sonra duyulur', async () => {
    for (const ana of [[], [SINIR]]) {
      const g = zincirli(ornekProje(), [Z0, Z0, Z0], ana), basla = vi.spyOn(IzZinciri.prototype, 'basla'), d = await cal(g, 0, 2000);
      await kadar(() => d.a.sonuncu >= 90000);
      const eski = (await dosya(g)).f, yeni = { ...g, surum: 2, klipler: g.klipler.map(x => x.iz === 1 ? { ...x, kazanc: 0.2 } : x) }, f = (await dosya(yeni)).f;
      d.a.tuket(1, 10000); await bekle(20);
      basla.mockClear();
      d.ver({ t: 'goruntu', goruntu: yeni });
      await kadar(() => d.a.yeniden > 0);
      expect(basla).toHaveBeenCalledTimes(1);
      await d.cek(1, 10000, SON); d.kapat();
      expect(fark(d, eski, 0, 14800)).toBe(0); expect(fark(d, f, 14800 + 256 + 300, SON)).toBeLessThan(ana.length ? 5e-3 : 2e-3); expect(sorunlar(d)).toEqual([]);
      basla.mockRestore();
    }
  });
  test('susturulan iz açılınca, efekt takılıp çıkarılınca ses kesilmez', async () => {
    const g = zincirli(ornekProje(), [Z1, Z0]), sus = ayir(g, 0, { sustur: true }), d = await cal(sus);
    await d.cek(1, 0, 60000);
    d.ver({ t: 'goruntu', goruntu: { ...g, surum: 5 } }); await bekle(300);
    await d.cek(1, 60000, 120000);
    const cik = { ...ayir(g, 1, { zincir: [] }), surum: 6 };
    d.ver({ t: 'goruntu', goruntu: cik }); await bekle(100);
    await d.cek(1, 120000, SON); d.kapat();
    expect(sorunlar(d)).toEqual([]);
    expect(fark(d, (await dosya(sus)).f, 0, 58000)).toBe(0);
    expect(fark(d, (await dosya(g)).f, 70000, 118000)).toBeLessThan(0.02);
    expect(fark(d, (await dosya(cik)).f, 160000, SON)).toBeLessThan(0.02);
  });
  test('disk geciktiğinde zincir beklenir, ses bozulmaz', async () => {
    const g = zincirli(ornekProje(), [Z0, Z1, Z0], [SINIR]), { f } = await dosya(g), asil = Okuyucu.prototype.onOku;
    let kez = 0;
    vi.spyOn(Okuyucu.prototype, 'onOku').mockImplementation(function (this: Okuyucu, y, b, s) { const p = asil.call(this, y, b, s); if (p) kez++; return p && p.then(() => bekle(25)); });
    const okunan = new Map<string, number>(), al = Okuyucu.prototype.al;
    vi.spyOn(Okuyucu.prototype, 'al').mockImplementation(function (this: Okuyucu, y, b, n, w) { const v = al.call(this, y, b, n, w); if (!v) okunan.set(y, 1); return v; });
    const d = await cal(g);
    await d.cek(1, 0, SON); d.kapat();
    expect(kez).toBeGreaterThan(5); expect(okunan.size).toBe(0); expect(sorunlar(d)).toEqual([]); expect(fark(d, f, 0, SON)).toBe(0);
  });
  test('döngüde zincir sürer: ikinci ve üçüncü tur aynı, dönüşte sıçrama yok', async () => {
    const g = zincirli(ornekProje(), [Z0, [d_('grafik-eq')]], [SINIR]), d = await cal(g, 25000, 40, [20000, 60000]);
    await d.cek(1, 25000, 150000); d.kapat();
    let en = 0, dolu = 0;
    for (let n = 65000; n < 105000; n++) { en = Math.max(en, Math.abs(d.a.kareler.get(n)![0] - d.a.kareler.get(n + 40000)![0])); dolu = Math.max(dolu, Math.abs(d.a.kareler.get(n)![0])); }
    expect(en).toBeLessThan(2e-3); expect(dolu).toBeGreaterThan(0.05); expect(sorunlar(d)).toEqual([]);
    expect(fark(d, (await dosya(g)).f, 25000, 54000)).toBeLessThan(2e-3);
  });
  test('sarmada ve sürüklemede zincir atlanır, ses gelir', async () => {
    const isle = vi.spyOn(IzZinciri.prototype, 'uret'), al = async (g: MiksGoruntusu, ef: Efektler | null): Promise<Duzenek> => {
      const d = new Duzenek(ef); await d.kur(g); d.ver({ t: 'sarma', nesil: 1, konum: 30000, hiz: 2 }); await d.cek(1, 30000, 70000); return d;
    };
    const a = await al(zincirli(ornekProje(), [Z0, Z1], [SINIR]), e), b = await al(ornekProje(), null);
    for (let n = 30000; n < 70000; n++) if (a.a.kareler.get(n)![0] !== b.a.kareler.get(n)![0]) throw new Error(`örnek ${n}`);
    a.ver({ t: 'tara', nesil: 2, konum: 60000, once: 50000 }); a.a.kareler.clear(); a.a.sonuncu = -Infinity;
    await kadar(() => a.a.sonuncu > 4000);
    expect([...a.a.kareler.values()].some(x => Math.abs(x[0]) > 0.01)).toBe(true); expect(isle).not.toHaveBeenCalled();
    a.kapat(); b.kapat();
  });
  test('tanınmayan ve takılamayan efekt izi susturmaz, bir kez söylenir; dosyada da', async () => {
    const g = zincirli(ornekProje(), [[d_('yok-boyle'), d_('normalize')]]), d = await cal(g);
    await d.cek(1, 0, 60000); d.ver({ t: 'goruntu', goruntu: { ...g, surum: 9 } }); await d.cek(1, 60000, 90000); d.kapat();
    const { f, s } = await dosya(g);
    expect(fark(d, (await dosya(ornekProje())).f, 0, 90000)).toBe(0); expect(f).toEqual((await dosya(ornekProje())).f);
    expect(d.olaylar.filter(o => o.t === 'hata')).toHaveLength(2); expect(s.uyarilar).toHaveLength(2);
  });
  test('eklenti yoksa ya da zincir çalışırken durursa iz efektsiz çalar ve söylenir', async () => {
    const g = zincirli(ornekProje(), [Z0], [SINIR]), ham = (await dosya(ornekProje())).f, a = await cal(g, 0, 40, null, null);
    await a.cek(1, 0, 50000); a.kapat();
    expect(fark(a, ham, 0, 50000)).toBe(0); expect(a.olaylar.filter(o => o.t === 'hata' && o.kod === 'efekt')).toHaveLength(1);
    const asil = IzZinciri.prototype.uret; let n = 0;
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(IzZinciri.prototype, 'uret').mockImplementation(function (this: IzZinciri, ...x) { if (++n > 60) throw new Error('deneme'); return asil.apply(this, x); });
    const b = await cal(g);
    await b.cek(1, 0, 150000); b.kapat();
    expect(b.olaylar.filter(o => o.t === 'hata' && o.kod === 'efekt')).toHaveLength(2);
    for (let i = 120000; i < 150000; i++) expect(b.a.kareler.get(i)![0]).toBe(ham[2 * i]);
  });
  test('çalarken art arda klip değişikliği: ısınan zincir silinmez, motor düşmez, ses son hâlin sesi', async () => {
    const o = ornekProje(), IZ = 16, zincir = [...Z0, d_('grafik-eq')], kur = (surum: number, kazanc: number): MiksGoruntusu => ({
      ...o, surum, izler: Array.from({ length: IZ }, (_, i) => ({ ...o.izler[0]!, id: `z${i}`, kazanc: 0.1, zincir })),
      klipler: Array.from({ length: IZ }, (_, i) => ({ ...o.klipler[0]!, iz: i, bas: i * 100, kazanc })),
    });
    const sil = vi.spyOn(IzKanali.prototype, 'sil'), d = await cal(kur(1, 1)), ic = d.m as unknown as { g: MiksGoruntusu; c: { akis: MiksAkisi } };
    let g = kur(1, 1), p = 0, isinirken = 0;
    await kadar(() => d.a.sonuncu > 4000);
    const { akis } = ic.c, bitti = akis.bitti.bind(akis);
    akis.bitti = v => { const oldu = bitti(v); if (oldu && ic.g !== g) isinirken++; return oldu; };
    for (let i = 0; i < 6; i++) {
      d.ver({ t: 'goruntu', goruntu: g = kur(i + 2, 0.5 + (i % 5) / 10) });
      if (i % 2 === 0) await kadar(() => ic.g === g);
      else while (ic.g !== g) { await bekle(1); d.a.tuket(1, p = Math.max(p, d.a.sonuncu - 1500)); }
    }
    expect(isinirken).toBeGreaterThan(0); expect(akis.takim.izler.some(k => sil.mock.instances.includes(k!))).toBe(false);
    const bas = d.a.sonuncu + 9600;
    await d.cek(1, p, bas + 60000); d.kapat();
    expect(d.olaylar.filter(x => x.t === 'hata')).toEqual([]); expect(fark(d, (await dosya(g)).f, bas + 20000, bas + 59000)).toBeLessThan(1e-3);
  });
  test('ana çıkış zincirine bip girmez', async () => {
    const g = zincirli(ornekProje(), [], [SINIR]), kare = 20000, yol = wavYap('bip.wav', 48000, 1, kare, 'f32', n => 0.9 * Math.sin(n * 0.1));
    const b: MiksGoruntusu = { ...g, kaynaklar: [...g.kaynaklar, { id: 'bip', yol, oran: 48000, kanal: 1, kare }], izler: [...g.izler, { id: 'bip', kazanc: 1.25, pan: 0, mono: 1, sustur: false, solo: false, zincir: [], anaDisi: true }], klipler: [...g.klipler, { kaynak: 'bip', iz: 3, bas: 30000, uzunluk: kare, kaynakBas: 0, kazanc: 1, girisFade: 0, cikisFade: 0, kat: 0 }] };
    const x = (await dosya(b)).f, y = (await dosya(g)).f;
    let en = 0;
    for (let n = 0; n < SON; n++) en = Math.max(en, Math.abs(x[2 * n]! - y[2 * n]! - (n >= 30000 && n < 50000 ? 0.9 * Math.sin((n - 30000) * 0.1) : 0)));
    expect(en).toBeLessThan(1e-6);
  });
  test('ses yüksekliği ve tepe: Audacity ölçümüyle aynı', async () => {
    const { f, s } = await dosya(ornekProje()), kanal = (c: number): Float32Array => Float32Array.from({ length: SON }, (_, n) => f[2 * n + c]!);
    const o = (await e.parca({ efekt: 'ses-yuksekligi-olc', oran: 48000, kanallar: [kanal(0), kanal(1)] })).olcumler;
    expect(Math.abs(s.lufs! - o['lufs']!)).toBeLessThan(0.02); expect(Math.abs(20 * Math.log10(s.tepe!) - o['tepe-dbfs']!)).toBeLessThan(1e-4);
    expect((await dosya({ ...ornekProje(), klipler: [] })).s.lufs).toBeNull();
  });
});

test('16 bit dosya: titreme her örneğe eklenir, efektsiz projede çıktı prototiptekiyle bit bit aynı', async () => {
  const kare = 60000, deger = (n: number, c: number): number => n % 20000 < 6000 ? 0 : Math.round(12000 * Math.sin(n * (0.03 + c * 0.01))) / 32768, yol = wavYap('s16.wav', 48000, 2, kare, 's16', deger);
  const g: MiksGoruntusu = { surum: 1, oran: 48000, anaZincir: [], anaKazanc: 1, uzunluk: kare, kaynaklar: [{ id: 'a', yol, oran: 48000, kanal: 2, kare }], izler: [{ id: 'z', kazanc: 1, pan: 0, mono: 1, sustur: false, solo: false, zincir: [] }], klipler: [{ kaynak: 'a', iz: 0, bas: 0, uzunluk: kare, kaynakBas: 0, kazanc: 0.7, girisFade: 0, cikisFade: 0, kat: 0 }] };
  const duz = (await dosya(g, kare, 32, null)).f, { f } = await dosya(g, kare, 16, null), bek = new Float32Array(duz.length), bayt = new Uint8Array(duz.length * 2), coz = new Float32Array(duz.length);
  let s = 0x9e3779b9;
  const r = (): number => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return (s >>> 0) / 4294967296; };
  for (let x = 0; x < duz.length; x++) bek[x] = duz[x]! + (r() - r()) / 32768;
  ornekKodla(bek, 's16', bayt); ornekCoz(bayt, 's16', 2, coz);
  let farkli = 0, titrek = 0;
  for (let x = 0; x < f.length; x++) { if (f[x] !== coz[x]) farkli++; if (x < 12000 && f[x] !== 0) titrek++; }
  expect(farkli).toBe(0); expect(titrek).toBeGreaterThan(1000);
});
