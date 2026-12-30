import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { describe, expect, test } from 'vitest';
import type { MiksGoruntusu, MiksKaynagi, ZincirDugumu } from '../../src/ortak/sozlesme.ts';
import { GercekTepe } from '../../src/cekirdek/gercekTepe.ts';
import { aktar, type AktarIsi, type AktarSonucu } from '../../src/motor/aktar.ts';
import { ayir } from '../../src/motor/ayir.ts';
import { Efektler } from '../../src/motor/efekt.ts';
import { Okuyucu } from '../../src/motor/okuyucu.ts';
import { Vazgecildi } from '../../src/motor/yaz.ts';
import { k, wavOku, wavYap } from './duzenek.ts';

const URUN = path.resolve(import.meta.dirname, '../../dist/yerel/resona-efekt.node'), VAR = fs.existsSync(URUN), O = 48000, db = (x: number): number => 20 * Math.log10(x);
const ffmpeg = spawnSync('ffmpeg', ['-version'], { windowsHide: true }).status === 0;
let e: Efektler | null = null;
const efektler = (): Efektler => e ??= new Efektler(URUN);
const rast = (tohum: number): (() => number) => { let s = tohum; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return s / 2147483648; }; };
const dugum = (kimlik: string, ayar: Record<string, number> = {}): ZincirDugumu => ({ kimlik, etkin: true, karisim: 1, ayar });
function miks(ad: string, kare: number, f: (n: number) => number, ek: { zincir?: ZincirDugumu[]; ana?: ZincirDugumu[]; oran?: number } = {}): MiksGoruntusu {
  const oran = ek.oran ?? O, yol = wavYap(`${ad}.wav`, oran, 1, kare, 'f32', f), s: MiksKaynagi = { id: ad, yol, oran, kanal: 1, kare };
  return { surum: 1, oran, kaynaklar: [s], izler: [{ id: 'i', kazanc: 1, pan: 0, mono: 1, sustur: false, solo: false, zincir: ek.zincir ?? [] }], klipler: [{ kaynak: ad, iz: 0, bas: 0, uzunluk: kare, kaynakBas: 0, kazanc: 1, girisFade: 0, cikisFade: 0, kat: 0 }], anaZincir: ek.ana ?? [], anaKazanc: 1, uzunluk: kare };
}
async function al(g: MiksGoruntusu, ek: Partial<AktarIsi> = {}, ef: Efektler | null = efektler()): Promise<AktarSonucu & { yol: string; f: Float32Array }> {
  const o = new Okuyucu(), yol = path.join(k, `c-${Math.random().toString(36).slice(2)}.wav`);
  try { const s = await aktar(g, { yol, bit: 32, bas: 0, son: g.uzunluk, ...ek }, o, ef, () => false, () => {}); return { ...s, yol, f: (await wavOku(yol)).f }; } finally { o.kapat(); }
}
const konusma = (guc: number, tohum = 5, alt = 0.5): ((n: number) => number) => { const r = rast(tohum); let y = 0; return n => { y += 0.35 * (r() - y); return guc * y * Math.max(0, Math.sin(2 * Math.PI * 3 * n / O)) ** 2 * (Math.floor(3 * n / O) % 5 === 2 ? 1 : alt) * (Math.sin(2 * Math.PI * 0.3 * n / O) > -0.5 ? 1 : 0); }; };
const artik = (): string[] => fs.readdirSync(k).filter(a => a.endsWith('.yarim'));

describe('gerçek tepe', () => {
  const olc = (kare: number, f: (n: number) => number, blok = 4096): number => { const t = new GercekTepe(1), v = Float32Array.from({ length: kare }, (_, n) => f(n)); for (let i = 0; i < kare; i += blok) t.ekle(v.subarray(i, i + blok)); return db(t.bitir()); };
  test('örneklerin arasında kalan tepeyi bulur: çeyrek hızda sinüs, 45 derece', () => {
    expect(olc(O, n => 0.5 * Math.sin(Math.PI / 2 * n + Math.PI / 4) * Math.min(1, n / 5000, (O - n) / 5000))).toBeCloseTo(db(0.5), 1);
    for (const f of [997, 4000, 6857, 8000, 12000, 15999]) for (const faz of [0, 0.4, 1.1]) { const d = olc(O / 2, n => 0.5 * Math.sin(2 * Math.PI * f * n / O + faz) * Math.min(1, n / 3000, (O / 2 - n) / 3000)) - db(0.5); expect(d).toBeLessThan(0.2); expect(d).toBeGreaterThan(-0.4); }
  });
  test('blok boyu sonucu değiştirmez; sessizlik sıfırdır; son örnekteki tepe kaçmaz', () => {
    const f = konusma(0.8), v = Array.from({ length: 50000 }, (_, n) => f(n));
    expect(olc(50000, n => v[n]!, 101)).toBeCloseTo(olc(50000, n => v[n]!, 50000), 9);
    expect(new GercekTepe(2).bitir()).toBe(0);
    expect(olc(1000, n => n === 999 ? 0.7 : 0)).toBeGreaterThanOrEqual(db(0.7) - 1e-6);
  });
  test('iki kanalı ayrı ölçer', () => { const t = new GercekTepe(2), v = new Float32Array(8000); for (let n = 0; n < 4000; n++) { v[2 * n] = 0.1; v[2 * n + 1] = n % 2 ? 0.6 : -0.6; } t.ekle(v); expect(t.bitir()).toBeGreaterThanOrEqual(0.6); });
});

describe.skipIf(!VAR)('YouTube yüksekliği', () => {
  const g = (ad: string, guc: number, sn = 12): MiksGoruntusu => miks(ad, sn * O, konusma(guc));
  test('kısık miks −14 LUFS’a gelir, gerçek tepe tavanı aşmaz; ffmpeg de aynısını ölçer', async () => {
    for (const bit of [16, 24, 32] as const) {
      const ham = await al(g(`kisik${bit}`, 0.6)), s = await al(g(`kisik${bit}`, 0.6), { bit, youtube: -1 });
      expect(ham.lufs!).toBeLessThan(-19); expect(db(ham.tepe) - 14 - ham.lufs!).toBeGreaterThan(0.5); expect(s.youtube!.onceki).toBe(ham.lufs); expect(s.youtube!.durum).toBe('oldu');
      expect(Math.abs(s.lufs! + 14)).toBeLessThanOrEqual(0.2); expect(s.youtube!.gercekTepeDb!).toBeLessThanOrEqual(-1); expect(s.kare).toBe(ham.kare); expect(s.kirpilan).toBe(0);
      if (ffmpeg) {
        const c = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', s.yol, '-af', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', windowsHide: true }).stderr, son = c.slice(c.lastIndexOf('Summary:'));
        expect(Math.abs(Number(/I:\s+(-?[\d.]+)/.exec(son)![1]) + 14)).toBeLessThanOrEqual(0.25); expect(Number(/Peak:\s+(-?[\d.]+)/.exec(son)![1])).toBeLessThanOrEqual(-0.8);
      }
    }
  });
  test('ezme sınırına dayanan konuşma sınırda bırakılır', async () => { const s = await al(miks('sinirda', 12 * O, konusma(0.6, 5, 0.4)), { youtube: -1 }); expect(s.youtube!.durum).toBe('ezilirdi'); expect(s.lufs!).toBeGreaterThan(-15.5); expect(s.lufs!).toBeLessThan(-14.2); expect(s.youtube!.gercekTepeDb!).toBeLessThanOrEqual(-1); });
  test('sınırlayıcı gerekmiyorsa yalnız kazanç: dosya mikse örneği örneğine orantılı', async () => {
    const f = (n: number): number => 0.02 * Math.sin(2 * Math.PI * 440 * n / O), ham = await al(miks('sinus', 5 * O, f)), s = await al(miks('sinus', 5 * O, f), { youtube: -1 }), kat = 10 ** ((-14 - ham.lufs!) / 20);
    let en = 0; for (let i = 0; i < s.f.length; i++) en = Math.max(en, Math.abs(s.f[i]! - ham.f[i]! * kat));
    expect(en).toBeLessThan(2e-3); expect(s.youtube!.durum).toBe('oldu');
  });
  test('yüksek miks kısılır', async () => { const f = (n: number): number => 0.9 * Math.sin(2 * Math.PI * 997 * n / O), s = await al(miks('yuksek', 5 * O, f), { youtube: -1 }); expect(s.lufs!).toBeCloseTo(-14, 1); expect(s.youtube!.gercekTepeDb!).toBeLessThan(-10); });
  test('sınırlayıcı zamanı kaydırmaz', async () => {
    const h = konusma(0.6), g = miks('kayma', 6 * O, h), ham = await al(g), s = await al(g, { youtube: -1 });
    const benzer = (d: number): number => { let t = 0; for (let n = 4 * O; n < 5 * O; n++) t += ham.f[2 * n]! * s.f[2 * (n + d)]!; return t; };
    expect([-3, -2, -1, 0, 1, 2, 3].reduce((a, b) => benzer(b) > benzer(a) ? b : a)).toBe(0);
  });
  test('ezmeden ulaşılamayan yükseklik zorlanmaz ve söylenir', async () => {
    const s = await al(miks('dik', 12 * O, n => n % O < 500 ? 0.9 * Math.sin(2 * Math.PI * 500 * n / O) * (1 - (n % O) / 500) : 0.0005 * Math.sin(n / 7)), { youtube: -1 });
    expect(s.youtube!.durum).toBe('ezilirdi'); expect(s.lufs!).toBeLessThan(-14.3); expect(s.lufs!).toBeGreaterThan(s.youtube!.onceki!); expect(s.youtube!.gercekTepeDb!).toBeLessThanOrEqual(-1);
  });
  test('tepeleri taşan miks: ses yalnız sınırlanır, ayrıca kısılmaz; kısaldıysa kısıldığı söylenir', async () => {
    const dik = (ust: number): ((n: number) => number) => n => (n % O < 900 ? ust : 0.06) * Math.sin(n / 13), ham = await al(miks('tasan', 8 * O, dik(4))), s = await al(miks('tasan', 8 * O, dik(4)), { bit: 24, youtube: -1 });
    expect(db(ham.tepe)).toBeGreaterThan(11); expect(s.youtube!.durum).toBe('kisildi'); expect(s.youtube!.onceki).toBe(ham.lufs); expect(s.lufs!).toBeLessThan(ham.lufs!); expect(s.youtube!.gercekTepeDb!).toBeLessThanOrEqual(-1); expect(s.kirpilan).toBe(0);
    const orta = (f: Float32Array): number => { let t = 0; for (let n = O + 30000; n < O + 34000; n++) t += f[2 * n]! ** 2; return 10 * Math.log10(t); }; expect(Math.abs(orta(s.f) - orta(ham.f))).toBeLessThan(1.5);
  });
  test('hedefin üstündeki tepeli miks yine hedefe iner', async () => { const f = konusma(3), h = await al(miks('ustte', 12 * O, f)), s = await al(miks('ustte', 12 * O, f), { youtube: -1 }); expect(h.lufs!).toBeGreaterThan(-13); expect(s.youtube!.durum).toBe('oldu'); expect(Math.abs(s.lufs! + 14)).toBeLessThanOrEqual(0.2); });
  test('ölçülemeyecek kadar kısa ama yüksek ses kısılır, ne kadar kısıldığı bilinir', async () => {
    const f = (n: number): number => 2 * Math.sin(n / 9), h = await al(miks('kisayuksek', 0.3 * O, f)), s = await al(miks('kisayuksek', 0.3 * O, f), { youtube: -1 });
    expect(h.lufs).toBeNull(); expect(s.youtube).toMatchObject({ onceki: null, durum: 'sessiz' }); expect(s.youtube!.gercekTepeDb!).toBeLessThanOrEqual(-1); expect(s.youtube!.kisilanDb).toBeGreaterThan(6.9); expect(db(h.tepe) - db(s.tepe)).toBeCloseTo(s.youtube!.kisilanDb, 2);
  });
  test('çok kısık miks en çok 24 dB yükselir', async () => { const s = await al(g('fisilti', 0.006), { youtube: -1 }); expect(s.youtube!.durum).toBe('cokKisik'); expect(s.lufs! - s.youtube!.onceki!).toBeCloseTo(24, 0); });
  test('bütünüyle sessiz ve çok kısa miks olduğu gibi yazılır', async () => {
    const s = await al(miks('sessiz', 3 * O, () => 0), { youtube: -1 }); expect(s).toMatchObject({ lufs: null, tepe: 0, youtube: { durum: 'sessiz', gercekTepeDb: null } }); expect(s.f.every(x => x === 0)).toBe(true);
    for (const kare of [1, 700, O / 5]) { const f = (n: number): number => 0.3 * Math.sin(n / 9 + 1), h = await al(miks(`kisa${kare}`, kare, f)), y = await al(miks(`kisa${kare}`, kare, f), { youtube: -1 }); expect(y.youtube!.durum).toBe('sessiz'); expect(y.youtube!.kisilanDb).toBe(0); expect(y.f).toEqual(h.f); }
  });
  test('efektler açılamadıysa sınırlayıcısız, tepeye kadar yükseltir', async () => { const s = await al(g('efektsiz', 0.6), { youtube: -1 }, null); expect(s.youtube!.durum).toBe('ezilirdi'); expect(s.youtube!.gercekTepeDb!).toBeLessThanOrEqual(-1); expect(s.youtube!.gercekTepeDb!).toBeGreaterThan(-1.2); });
  test('vazgeçince yarım dosya kalmaz, hedefteki eski dosya durur', async () => {
    const o = new Okuyucu(), yol = path.join(k, 'eski.wav'); fs.writeFileSync(yol, 'eski');
    for (const adim of [5, 100, 200]) { let n = 0; await expect(aktar(g('vazgec', 0.6), { yol, bit: 24, bas: 0, son: 12 * O, youtube: -1 }, o, efektler(), () => false, () => {}, () => ++n > adim)).rejects.toBeInstanceOf(Vazgecildi); }
    o.kapat(); expect(fs.readFileSync(yol, 'utf8')).toBe('eski'); expect(artik()).toEqual([]);
  });
});

describe.skipIf(!VAR)('yankı kuyruğu', () => {
  const vur = (n: number): number => n > 2 * O - 4800 ? 0.4 * Math.sin(n / 11) : 0, eko = [dugum('eko', { gecikme: 0.25, azalma: 0.5 })];
  test('efektsiz ve kuyruksuz mikste uzunluk değişmez', async () => {
    for (const zincir of [[], [dugum('kompresor')], [dugum('limiter')]]) { const s = await al(miks(`duz${zincir[0]?.kimlik}`, 2 * O, vur, { zincir }), { kuyruk: 'uzat' }); expect(s.kare).toBe(2 * O); expect(s.kuyruk).toBeUndefined(); }
  });
  const sonaKadar = (n: number): number => 0.3 * Math.sin(n / 11), suzgec = dugum('klasik-suzgec', { yon: 1 }), eq = dugum('grafik-eq', { b1000: 3 });
  test('süzgeç ve ekolayzer yankı sayılmaz: dosya uzamaz, videonun sonu kısılmaz', async () => {
    for (const [ad, zincir, ana] of [['suzgec', [suzgec], []], ['eq', [eq], []], ['ana', [], [suzgec]], ['kapali', [suzgec, { ...dugum('yanki'), etkin: false }], []], ['kapi', [dugum('gurultu-kapisi'), dugum('bas-tiz')], []]] as const) {
      const g = miks(`y-${ad}`, 3 * O, sonaKadar, { zincir: [...zincir], ana: [...ana] }), duz = await al(g);
      for (const kuyruk of ['uzat', 'sondur'] as const) { const s = await al(g, { kuyruk }); expect(s.kare, ad).toBe(3 * O); expect(s.kuyruk, ad).toBeUndefined(); expect(s.f, ad).toEqual(duz.f); }
    }
  });
  test('sona gelmeden susmuş yankı, süzgeçli müziğin sonunu kısmaz', async () => {
    const a = miks('erken', O / 2, sonaKadar, { zincir: [dugum('eko', { gecikme: 0.1, azalma: 0.2 })] }), b = miks('muzik', 3 * O, sonaKadar, { zincir: [suzgec] }), g: MiksGoruntusu = { ...a, uzunluk: 3 * O, kaynaklar: [...a.kaynaklar, ...b.kaynaklar], izler: [a.izler[0]!, { ...b.izler[0]!, id: 'j' }], klipler: [...a.klipler, { ...b.klipler[0]!, iz: 1 }] }, duz = await al(g);
    for (const kuyruk of ['uzat', 'sondur'] as const) { const s = await al(g, { kuyruk }); expect(s.kare).toBe(3 * O); expect(s.kuyruk).toBeUndefined(); expect(s.f).toEqual(duz.f); }
  });
  test('duyulmayacak kadar kısık kalan yankı videonun sonunu kısmaz, WAV’da yine de kesilmez', async () => {
    const g = miks('fisilti-yanki', 2 * O, n => n > 2 * O - 4800 ? 0.0015 * Math.sin(n / 11) : 0, { zincir: eko }), duz = await al(g), v = await al(g, { kuyruk: 'sondur' }), w = await al(g, { kuyruk: 'uzat' });
    expect(v.kuyruk).toBeUndefined(); expect(v.f).toEqual(duz.f); expect(w.kuyruk).toBeGreaterThan(O / 10);
  });
  test('yankı ölçülürken ilerleme bildirilir ve vazgeçilebilir', async () => {
    const g = miks('olcum', 3 * O, sonaKadar, { zincir: [dugum('yanki')] }), l: number[] = [], o = new Okuyucu(), yol = path.join(k, 'olcum-c.wav'), is = (vazgecti: () => boolean): Promise<AktarSonucu> => aktar(g, { yol, bit: 24, bas: 0, son: 3 * O, kuyruk: 'uzat' }, o, efektler(), () => false, x => l.push(x), vazgecti);
    const s = await is(() => false), toplam = l.length; expect(toplam).toBeGreaterThan(10); expect(l.every((x, i) => x > 0 && x <= 1 && (!i || x >= l[i - 1]!))).toBe(true);
    l.length = 0; fs.unlinkSync(yol); await expect(is(() => l.length >= 5)).rejects.toBeInstanceOf(Vazgecildi); expect(l).toHaveLength(5); expect(fs.existsSync(yol)).toBe(false); expect(artik()).toEqual([]); expect(s.kuyruk).toBeGreaterThan(0);
    const klasor = path.join(k, 'olcum-iz'), d = { goruntu: g, klasor, dosyalar: [{ iz: 0, ad: 'a.wav', kanal: 1 }], bit: 24 as const, islenmis: true, son: 3 * O }; l.length = 0;
    await expect(ayir(d, o, efektler(), () => l.length >= 5, () => false, x => l.push(x))).rejects.toBeInstanceOf(Vazgecildi); expect(l).toHaveLength(5); expect(fs.existsSync(klasor)).toBe(false);
    l.length = 0; const t = await ayir(d, o, efektler(), () => false, () => false, x => l.push(x)); o.kapat(); expect(t.kuyruk).toBe(s.kuyruk); expect(t.kare).toBe(3 * O + t.kuyruk!); expect(l.every((x, i) => x > 0 && x <= 1 && (!i || x >= l[i - 1]!))).toBe(true);
  });
  test('yankı sessizleşene kadar dosyaya girer, ondan önceki ses değişmez', async () => {
    for (const [ad, zincir, ana] of [['yanki', [dugum('yanki')], []], ['eko', eko, []], ['ana', [], [dugum('yanki')]]] as const) {
      const g = miks(`k-${ad}`, 2 * O, vur, { zincir: [...zincir], ana: [...ana] }), kisa = await al(g), s = await al(g, { kuyruk: 'uzat' });
      expect(kisa.kare).toBe(2 * O); expect(s.kare, ad).toBeGreaterThan(2 * O + O / 4); expect(s.kare).toBeLessThanOrEqual(22 * O); expect(s.kuyruk).toBe(s.kare - 2 * O); expect(s.f.subarray(0, 4 * O)).toEqual(kisa.f);
      let son = 0; for (let i = 2 * (s.kare - 100); i < s.f.length; i++) son = Math.max(son, Math.abs(s.f[i]!)); expect(son).toBeLessThan(3e-4);
    }
  });
  test('bitmeyen eko en çok 20 sn uzar ve yumuşakça kapanır', async () => {
    const s = await al(miks('uzuneko', 2 * O, vur, { zincir: [dugum('eko', { gecikme: 1, azalma: 0.97 })] }), { kuyruk: 'uzat' });
    expect(s.kare).toBeLessThanOrEqual(22 * O); expect(s.kare).toBeGreaterThan(12 * O); let son = 0; for (let i = s.f.length - 200; i < s.f.length; i++) son = Math.max(son, Math.abs(s.f[i]!)); expect(son).toBeLessThan(2e-3);
  });
  test('videoda uzunluk değişmez, son çeyrek saniye kısılarak biter', async () => {
    const g = miks('vid', 2 * O, vur, { zincir: eko }), duz = await al(g, { son: 2 * O + 9600 }), s = await al(g, { son: 2 * O + 9600, kuyruk: 'sondur' });
    expect(s.kare).toBe(2 * O + 9600); expect(s.kuyruk).toBeGreaterThan(0); const b = 2 * (2 * O + 9600 - O / 4); expect(s.f.subarray(0, b)).toEqual(duz.f.subarray(0, b)); expect(Math.abs(s.f.at(-1)!)).toBeLessThan(1e-5);
  });
  test('ayrılan izlerin hepsi aynı kuyruğu alır, toplamları kuyruklu mikse eşittir', async () => {
    const a = miks('sa', 2 * O, vur, { zincir: eko }), b = miks('sb', 2 * O, n => 0.1 * Math.sin(n / 23)), g: MiksGoruntusu = { ...a, kaynaklar: [...a.kaynaklar, ...b.kaynaklar], izler: [a.izler[0]!, { ...b.izler[0]!, id: 'j' }], klipler: [...a.klipler, { ...b.klipler[0]!, iz: 1 }] };
    const m = await al(g, { kuyruk: 'uzat' }), o = new Okuyucu(), klasor = path.join(k, 'ayrik'), s = await ayir({ goruntu: g, klasor, dosyalar: [{ iz: 0, ad: 'a.wav', kanal: 1 }, { iz: 1, ad: 'b.wav', kanal: 1 }], bit: 32, islenmis: true, son: 2 * O }, o, efektler(), () => false, () => false, () => {}); o.kapat();
    const x = (await wavOku(path.join(klasor, 'a.wav'))).f, y = (await wavOku(path.join(klasor, 'b.wav'))).f; expect(s.kare).toBe(m.kare); expect(x.length).toBe(m.kare); expect(y.length).toBe(m.kare);
    let en = 0; for (let n = 0; n < m.kare; n++) en = Math.max(en, Math.abs(x[n]! + y[n]! - m.f[2 * n]!)); expect(en).toBeLessThan(3e-7);
  });
  test('kuyruk da YouTube yüksekliğine girer', async () => { const s = await al(miks('ky', 6 * O, konusma(0.6), { zincir: eko }), { kuyruk: 'uzat', youtube: -1 }); expect(s.kuyruk).toBeGreaterThan(0); expect(Math.abs(s.lufs! + 14)).toBeLessThanOrEqual(0.2); expect(s.youtube!.gercekTepeDb!).toBeLessThanOrEqual(-1); });
});
