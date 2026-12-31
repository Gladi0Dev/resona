import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import type { Proje } from '../../src/ortak/proje.ts';
import type { Islem } from '../../src/ortak/sozlesme.ts';
import { ayirDosyalari, ayirGoruntusu, ayirKlasorAdi, izDosyaAdi, izDurumlari } from '../../src/cekirdek/ayir.ts';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { miksGoruntusu } from '../../src/cekirdek/miks.ts';
import { ornekCoz, ornekKodla, wavBasligiOku, wavBasligiYaz, type Depo } from '../../src/cekirdek/wav.ts';
import { aktar } from '../../src/motor/aktar.ts';
import { Vazgecildi } from '../../src/motor/yaz.ts';
import { ayir, ayirTemizle, eskiYarimlariSil, type AyirSonucu } from '../../src/motor/ayir.ts';
import { Efektler } from '../../src/motor/efekt.ts';
import { Okuyucu } from '../../src/motor/okuyucu.ts';
import { rast, sesMedyasi } from '../cekirdek/uretec.ts';

const URUN = path.resolve(import.meta.dirname, '../../dist/yerel/resona-efekt.node');
let k = '';
beforeAll(() => { const t = process.env['RESONA_GECICI'] ?? os.tmpdir(); fs.mkdirSync(t, { recursive: true }); k = fs.mkdtempSync(path.join(t, 'ayir-')); });
afterAll(() => { fs.rmSync(k, { recursive: true, force: true }); });

const O = 48000, uygula = (p: Proje, i: Islem | null): Proje => { if (!i) throw new Error('işlem kurulamadı'); return I.uygula(p, i, 'ileri'); };
const yolu = (m: { id: string }): string => path.join(k, `${m.id}.wav`);
const deger = (tohum: number, i: number): number => Math.fround(((Math.imul(i + 1, 2654435761) ^ Math.imul(tohum + 7, 40503)) >> 8) / 2 ** 23 * 0.4);
function ses(p: Proje, ad: string, kare: number, kanal: number, konum: number, depo: Depo = 'f32', oran: 44100 | 48000 = O): Proje {
  const m = sesMedyasi(kare, oran, kanal), v = Float32Array.from({ length: kare * kanal }, (_, i) => deger(p.medya.length, i)), b = new Uint8Array(v.length * { s16: 2, s24: 3, s32: 4, f32: 4, f64: 8 }[depo]);
  ornekKodla(v, depo, b);
  fs.writeFileSync(yolu(m), Buffer.concat([wavBasligiYaz({ oran, kanal, kare, depo }), b]));
  return uygula(p, I.sesEkle(p, m, I.belgeKur(m), ad, 'diger', konum, true));
}
async function wavOku(y: string): Promise<{ f: Float32Array; b: Awaited<ReturnType<typeof wavBasligiOku>> }> {
  const h = fs.readFileSync(y), b = await wavBasligiOku(async (p, n) => h.subarray(p, p + n), h.length), f = new Float32Array(b.kare * b.kanal);
  ornekCoz(h.subarray(b.veriBas), b.depo, b.kanal, f);
  return { f, b };
}
const son = (p: Proje): number => Math.max(...p.klipler.map(x => x.bas + x.uzunluk));
const bos = (ad: string, oran: 48000): Proje => ({ ...bosProje(ad, oran), izler: [] });
let no = 0;
async function calis(p: Proje, islenmis: boolean, bit: 24 | 32, izler = p.izler.map(z => z.id), ek: { dursun?: (n: number) => boolean; uzunluk?: number; e?: Efektler } = {}): Promise<{ klasor: string; s: AyirSonucu; adlar: string[] }> {
  const g = ayirGoruntusu(p, islenmis, yolu), dosyalar = ayirDosyalari(p, g, izler, islenmis), klasor = path.join(k, `cikti${++no}`), o = new Okuyucu();
  let n = 0;
  try { return { klasor, s: await ayir({ goruntu: g, klasor, dosyalar, bit, islenmis, son: ek.uzunluk ?? son(p) }, o, ek.e ?? null, () => ek.dursun?.(++n) ?? false, () => false, () => {}), adlar: dosyalar.map(d => d.ad) }; } finally { o.kapat(); }
}
function kurgu(): Proje {
  let p = ses(ses(ses(ses(bos('Kurgu', O), 'Nehir', 90000, 1, 1000, 's24'), 'Müzik', 150001, 2, 0, 's16'), 'Efekt', 60000, 1, 40000), 'Telsiz', 44100, 2, 12345, 'f32', 44100);
  const [a, b, c, d] = p.izler as [typeof p.izler[0], typeof p.izler[0], typeof p.izler[0], typeof p.izler[0]], degis = (id: string, x: object): void => { p = uygula(p, I.izDegistir(p, id, x, '')); };
  degis(a.id, { kazanc: -3 }); degis(b.id, { kazanc: -12.5, pan: 0.3 }); degis(c.id, { pan: -0.6 }); degis(d.id, { kazanc: 2, fazTers: true }); degis(p.master.id, { kazanc: -1.5 });
  p = uygula(p, I.klipKazanc(p, [p.klipler[0]!.id], 4));
  p = uygula(p, I.klipBol(p, [p.klipler[0]!.id], 30000));
  return { ...p, klipler: p.klipler.map((x, i) => ({ ...x, girisFade: { uzunluk: 500 + i * 100, egri: 'kosinus' as const, bukum: 0, capraz: false }, cikisFade: { uzunluk: 900, egri: 'kosinus' as const, bukum: 0, capraz: false } })) };
}

describe('izleri ayır', () => {
  test('ham: kaynakla örneği örneğine aynı, çevresi sıfır; ayarlar işlemez; hepsi aynı uzunlukta', async () => {
    const p = kurgu(), uz = son(p), { klasor, s, adlar } = await calis(p, false, 32);
    expect(adlar).toEqual(['01 Nehir.wav', '02 Müzik.wav', '03 Efekt.wav', '04 Telsiz.wav']); expect(fs.readdirSync(klasor).sort()).toEqual(adlar); expect(s.kare).toBe(uz);
    for (const [i, kanal, bas, kare] of [[0, 1, 1000, 90000], [1, 2, 0, 150001], [2, 1, 40000, 60000]] as const) {
      const { f, b } = await wavOku(path.join(klasor, adlar[i]!)), kay = (await wavOku(yolu(p.medya[i]!))).f;
      expect(b).toMatchObject({ kare: uz, kanal, oran: O, depo: 'f32', kesik: false });
      let fark = 0;
      for (let n = 0; n < uz; n++) for (let c = 0; c < kanal; c++) if (f[n * kanal + c] !== (n >= bas && n < bas + kare ? kay[(n - bas) * kanal + c] : 0)) fark++;
      expect(fark).toBe(0);
    }
    expect((await wavOku(path.join(klasor, adlar[3]!))).b).toMatchObject({ kare: uz, kanal: 2 });
  });
  test('ham 24 bit: 24 bitlik kaynak yine aynı', async () => {
    const p = kurgu(), { klasor, adlar } = await calis(p, false, 24, [p.izler[0]!.id]), { f, b } = await wavOku(path.join(klasor, adlar[0]!)), kay = (await wavOku(yolu(p.medya[0]!))).f;
    expect(b.depo).toBe('s24');
    for (let n = 0; n < 90000; n++) if (f[1000 + n] !== kay[n]) throw new Error(`örnek ${n}`);
  });
  test('ham: 6 kanallı ses 6 kanal kalır', async () => {
    const p = ses(bos('x', O), 'Film', 3001, 6, 500), { klasor, adlar } = await calis(p, false, 32), { f, b } = await wavOku(path.join(klasor, adlar[0]!)), kay = (await wavOku(yolu(p.medya[0]!))).f;
    expect(b).toMatchObject({ kanal: 6, kare: 3501 });
    for (let n = 0; n < kay.length; n++) if (f[3000 + n] !== kay[n]) throw new Error(`örnek ${n}`);
  });
  test('işlenmiş izlerin toplamı mikse eşit; hepsi iki kanallı', async () => {
    const p = kurgu(), uz = son(p), { klasor, adlar } = await calis(p, true, 32), o = new Okuyucu(), miks = path.join(k, 'miks.wav');
    await aktar(miksGoruntusu(p, 1, yolu), { yol: miks, bit: 32, bas: 0, son: uz }, o, null, () => false, () => {}); o.kapat();
    const m = (await wavOku(miks)).f, t = new Float64Array(uz * 2), kanallar: number[] = [];
    for (const a of adlar) { const { f, b } = await wavOku(path.join(klasor, a)); kanallar.push(b.kanal); for (let n = 0; n < uz; n++) { t[2 * n]! += f[n * b.kanal]!; t[2 * n + 1]! += f[n * b.kanal + b.kanal - 1]!; } }
    expect(kanallar).toEqual([2, 2, 2, 2]);
    let en = 0, tepe = 0;
    for (let i = 0; i < t.length; i++) { en = Math.max(en, Math.abs(t[i]! - m[i]!)); tepe = Math.max(tepe, Math.abs(m[i]!)); }
    expect(tepe).toBeGreaterThan(0.3); expect(en).toBeLessThan(3e-7);
  });
  test('işlenmiş iz geri konup üç kez daha ayrılsa da düzeyi değişmez; mono, stereo, kısılmış, tek başına ya da birlikte', async () => {
    const miksle = async (p: Proje): Promise<Float32Array> => { const o = new Okuyucu(), y = path.join(k, `tur${++no}.wav`); await aktar(miksGoruntusu(p, 1, yolu), { yol: y, bit: 32, bas: 0, son: son(p) }, o, null, () => false, () => {}); o.kapat(); return (await wavOku(y)).f; };
    const geriKoy = async (klasor: string, adlar: string[], ad: string): Promise<Proje> => { let p = bos(ad, O); for (const a of adlar) { const y = path.join(klasor, a), { b } = await wavOku(y), m = sesMedyasi(b.kare, b.oran as 48000, b.kanal); fs.copyFileSync(y, yolu(m)); p = uygula(p, I.sesEkle(p, m, I.belgeKur(m), a, 'diger', 0, true)); } return p; };
    for (const yasa of [-3, 0, -4.5, -6] as const) for (const bit of [24, 32] as const) for (const kur of [() => ses(bos('Tek', O), 'Ses', 60000, 1, 500), kurgu]) {
      let p: Proje = { ...kur(), panYasasi: yasa }; const ilk = await miksle(p), pay = bit === 24 ? p.izler.length * 3 * 2 ** -23 : 1e-6;
      for (let tur = 1; tur <= 3; tur++) { const { klasor, adlar } = await calis(p, true, bit); p = { ...await geriKoy(klasor, adlar, `Tur ${tur}`), panYasasi: yasa }; const f = await miksle(p); let en = 0; for (let i = 0; i < ilk.length; i++) en = Math.max(en, Math.abs(f[i]! - ilk[i]!)); expect(f.length).toBe(ilk.length); expect(en, `yasa ${yasa}, ${bit} bit, tur ${tur}`).toBeLessThan(pay); }
    }
  });
  test.skipIf(!fs.existsSync(URUN))('zincirli izler: işlenmiş dosyaların toplamı zincirli mikse eşit, ana çıkış zinciri uygulanmaz; hamda zincir yok', async () => {
    const e = new Efektler(URUN), ef = (tur: string, param = {}): Proje['izler'][0]['efektler'][0] => ({ id: crypto.randomUUID(), tur, surum: 1, acik: true, karisim: 1, konum: 'faderOnce', param });
    let p = kurgu();
    const dalga = [[ef('kompresor', { esik: -30 })], [ef('grafik-eq'), ef('limiter', { esik: -9, tavan: -9 })], [ef('yanki')], []];
    p = { ...p, izler: p.izler.map((z, i) => ({ ...z, efektler: dalga[i]! })), master: { ...p.master, efektler: [ef('limiter', { esik: -20, tavan: -20 })] } };
    const uz = son(p), { klasor, adlar, s } = await calis(p, true, 32, undefined, { e }), o = new Okuyucu(), miks = path.join(k, 'zmiks.wav'), ana = path.join(k, 'zana.wav'), g = miksGoruntusu(p, 1, yolu);
    const sn = await aktar({ ...g, anaZincir: [] }, { yol: miks, bit: 32, bas: 0, son: uz }, o, e, () => false, () => {}), sa = await aktar(g, { yol: ana, bit: 32, bas: 0, son: uz }, o, e, () => false, () => {}); o.kapat();
    const m = (await wavOku(miks)).f, t = new Float64Array(uz * 2), kanallar: number[] = [];
    for (const a of adlar) { const { f, b } = await wavOku(path.join(klasor, a)); kanallar.push(b.kanal); for (let n = 0; n < uz; n++) { t[2 * n]! += f[n * b.kanal]!; t[2 * n + 1]! += f[n * b.kanal + b.kanal - 1]!; } }
    let en = 0;
    for (let i = 0; i < t.length; i++) en = Math.max(en, Math.abs(t[i]! - m[i]!));
    expect(kanallar).toEqual([2, 2, 2, 2]); expect(en).toBeLessThan(3e-7); expect(sa.tepe).toBeLessThan(0.11); expect(sn.tepe).toBeGreaterThan(0.2);
    expect(s.olcumler.map(x => x.iz)).toEqual([0, 1, 2, 3]); expect(s.olcumler.every(x => x.tepe > 0 && x.lufs !== null)).toBe(true); expect(s.uyarilar).toEqual([]);
    const h1 = await calis(p, false, 32, undefined, { e }), h2 = await calis({ ...p, izler: p.izler.map(z => ({ ...z, efektler: [] })) }, false, 32);
    for (const [i, a] of h1.adlar.entries()) expect(fs.readFileSync(path.join(h1.klasor, a)).equals(fs.readFileSync(path.join(h2.klasor, h2.adlar[i]!)))).toBe(true);
  });
  test('ham: 16 bit ses 24 ve 32 bitte örneği örneğine aynı', async () => {
    const p = ses(bos('x', O), 'Ses', 30001, 1, 700, 's16'), kay = (await wavOku(yolu(p.medya[0]!))).f;
    for (const bit of [24, 32] as const) { const { klasor, adlar } = await calis(p, false, bit), { f } = await wavOku(path.join(klasor, adlar[0]!)); for (let n = 0; n < kay.length; n++) if (f[700 + n] !== kay[n]) throw new Error(`örnek ${n}`); }
  });
  test('susturulmuş iz istenince sesiyle yazılır, solo dikkate alınmaz; öneri susan ve boş izi işaretlemez', async () => {
    let p = kurgu();
    p = uygula(p, I.izDegistir(p, p.izler[0]!.id, { sustur: true }, '')); p = uygula(p, I.izDegistir(p, p.izler[1]!.id, { solo: true }, '')); p = uygula(p, I.izEkle(p, 'Boş'));
    expect(izDurumlari(p).map(x => [x.klip, x.sustu, x.sec])).toEqual([[2, true, false], [1, false, true], [1, false, true], [1, false, true], [0, false, false]]);
    const { klasor, adlar } = await calis(p, true, 32);
    expect(adlar).toHaveLength(5);
    for (const [i, a] of adlar.entries()) { const { f, b } = await wavOku(path.join(klasor, a)); expect(b.kare).toBe(son(p)); expect(f.some(x => x !== 0)).toBe(i < 4); }
  });
  test('özgün ses izi önerilmez, istenince yazılır', () => {
    const p = kurgu(), q = { ...p, izler: p.izler.map((z, i) => i ? z : { ...z, rol: 'kilavuz' as const }) };
    expect(izDurumlari(p).map(x => x.sec)).toEqual([true, true, true, true]); expect(izDurumlari(q).map(x => [x.sustu, x.sec])).toEqual([[false, false], [false, true], [false, true], [false, true]]);
  });
  test('25 iz 25 dosya', async () => {
    let p = bos('Çok', O);
    for (let i = 0; i < 25; i++) p = ses(p, i % 2 ? 'Aynı ad' : `İz/${i}`, 2000 + i, 1, i * 300);
    const { klasor, adlar } = await calis(p, true, 24), l = fs.readdirSync(klasor);
    expect(l).toHaveLength(25); expect(new Set(adlar.map(a => a.toLowerCase())).size).toBe(25);
    expect(new Set(l.map(a => fs.statSync(path.join(klasor, a)).size)).size).toBe(1);
  });
  test('vazgeçince ve hata olunca ne dosya ne klasör kalır', async () => {
    const p = kurgu();
    for (const dur of [1, 4, 6]) { await expect(calis(p, true, 24, undefined, { dursun: n => n >= dur, uzunluk: 600000 })).rejects.toBeInstanceOf(Vazgecildi); expect(fs.existsSync(path.join(k, `cikti${no}`))).toBe(false); }
    fs.truncateSync(yolu(p.medya[2]!), 5000);
    await expect(calis(p, false, 32)).rejects.toThrow('“03 Efekt” izindeki bir ses dosyası eksik'); expect(fs.existsSync(path.join(k, `cikti${no}`))).toBe(false);
    fs.rmSync(yolu(p.medya[2]!));
    await expect(calis(p, false, 32)).rejects.toThrow('açılamadı'); expect(fs.existsSync(path.join(k, `cikti${no}`))).toBe(false);
  });
  test('var olan klasöre dokunmaz; ad numaralanır', async () => {
    const p = kurgu(), y = path.join(k, `cikti${no + 1}`);
    fs.mkdirSync(y); fs.writeFileSync(path.join(y, '01 Nehir.wav'), 'eski');
    await expect(calis(p, true, 24)).rejects.toMatchObject({ code: 'EEXIST' });
    expect(fs.readFileSync(path.join(y, '01 Nehir.wav'), 'utf8')).toBe('eski');
    const var_ = new Set(['Kurgu - izler', 'Kurgu - izler 2']);
    expect(ayirKlasorAdi(p, a => var_.has(a))).toBe('Kurgu - izler 3');
  });
  test('zorla kapanmadan kalan yarım klasör temizlenir, başkasınınki durur; temizlik yabancı dosyaya dokunmaz', () => {
    const ust = path.join(k, 'ust'), once = new Date(Date.now() - 3_600_000), yap = (ad: string, dosyalar: string[], eski: boolean): string => {
      const y = path.join(ust, ad); fs.mkdirSync(y, { recursive: true });
      for (const a of dosyalar) { fs.writeFileSync(path.join(y, a), 'x'); if (eski) fs.utimesSync(path.join(y, a), once, once); }
      if (eski) fs.utimesSync(y, once, once);
      return y;
    };
    const a = yap('P - izler', ['.01 A.wav.0123abcd.yarim'], true), b = yap('P - izler 2', ['.01 A.wav.0123abcd.yarim', '01 A.wav'], true), c = yap('P - izler 3', ['.01 A.wav.0123abcd.yarim'], false), d = yap('P - izler son', ['.01 A.wav.0123abcd.yarim'], true);
    eskiYarimlariSil(ust, 'P - izler');
    expect([a, b, c, d].map(x => fs.existsSync(x))).toEqual([false, true, true, true]);
    fs.writeFileSync(path.join(c, 'not.txt'), 'x'); ayirTemizle(c, ['01 A.wav']);
    expect(fs.readdirSync(c)).toEqual(['not.txt']);
    ayirTemizle(b, ['01 A.wav']); expect(fs.existsSync(b)).toBe(false);
  });
  test('dosya adları güvenli ve ayrı', () => {
    let p = bos('CON', O);
    const adlar = ['CON', '  ..', 'a/b:c*?"<>|', 'x'.repeat(200), '😀'.repeat(60), 'Şule Çığ', 'nokta.', 'A', 'a', '', '\u202eters'];
    for (const _ of adlar) p = uygula(p, I.izEkle(p, 'z'));
    p = { ...p, izler: p.izler.map((z, i) => ({ ...z, ad: adlar[i]! })) };
    const l = p.izler.map(z => izDosyaAdi(p, z));
    expect(l.slice(0, 3)).toEqual(['01 CON.wav', '02 İz.wav', '03 a b c.wav']); expect(l[5]).toBe('06 Şule Çığ.wav'); expect(l[6]).toBe('07 nokta.wav'); expect(l[9]).toBe('10 İz.wav');
    for (const a of l) { expect(a.length).toBeLessThan(50); expect(a.isWellFormed()).toBe(true); expect(a).not.toMatch(/[<>:"/\\|?*\x00-\x1f\u202e]/); }
    expect(new Set(l.map(a => a.toLowerCase())).size).toBe(l.length);
    expect(ayirKlasorAdi(p, () => false)).toBe('Proje - izler');
  });
  test('rastgele kurgu: toplam yine mikse eşit', async () => {
    const r = rast(41);
    for (let t = 0; t < 3; t++) {
      let p = bos('r', O);
      for (let i = 0; i < 4; i++) p = ses(p, `i${i}`, 5000 + Math.floor(r() * 9000), 1 + Math.floor(r() * 2), Math.floor(r() * 9000));
      const ilk = p.izler[0]!.id;
      p = { ...p, klipler: p.klipler.map((x, i) => ({ ...x, iz: r() < 0.4 ? ilk : x.iz, kat: i, kazanc: Math.round(r() * 12 - 9), girisFade: { uzunluk: Math.floor(r() * 2000), egri: 'kosinus' as const, bukum: 0, capraz: false } })), izler: p.izler.map(z => ({ ...z, pan: r() < 0.5 ? 0 : r() * 2 - 1, kazanc: -6 * r() })) };
      const uz = son(p), { klasor, adlar } = await calis(p, true, 32), o = new Okuyucu(), miks = path.join(k, `r${t}.wav`);
      await aktar(miksGoruntusu(p, 1, yolu), { yol: miks, bit: 32, bas: 0, son: uz }, o, null, () => false, () => {}); o.kapat();
      const m = (await wavOku(miks)).f, tp = new Float64Array(uz * 2);
      for (const a of adlar) { const { f, b } = await wavOku(path.join(klasor, a)); for (let n = 0; n < uz; n++) { tp[2 * n]! += f[n * b.kanal]!; tp[2 * n + 1]! += f[n * b.kanal + b.kanal - 1]!; } }
      expect(Math.max(...Array.from({ length: 100 }, (_, i) => { let e = 0; for (let n = i; n < tp.length; n += 100) e = Math.max(e, Math.abs(tp[n]! - m[n]!)); return e; }))).toBeLessThan(3e-7);
    }
  });
});
