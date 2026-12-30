import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, expect, test, vi } from 'vitest';
import type { Medya, Proje, SesBelgesi } from '../../src/ortak/proje.ts';
import type { GuzelAyar, Islem } from '../../src/ortak/sozlesme.ts';
import { ayirGoruntusu } from '../../src/cekirdek/ayir.ts';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { Depo } from '../../src/cekirdek/depo.ts';
import { GUZEL_EKI, guzelAyar, guzelAyarOku, hamaDon, hamSes, islenecekKlipler, islenmisBelgeKur, islenmisKoy, izGuzelAyari, klipGuzeli, notYazilari } from '../../src/cekirdek/guzellestir.ts';
import * as I from '../../src/cekirdek/islemler.ts';
import { butunMu, kiyasAraligi, miksGoruntusu, zincirKur } from '../../src/cekirdek/miks.ts';
import { sesMedyasi } from './uretec.ts';

const kok = fs.mkdtempSync(path.join(os.tmpdir(), 'guzel-'));
afterAll(() => { fs.rmSync(kok, { recursive: true, force: true }); });
const yol = (m: { id: string }): string => m.id;
const uygula = (p: Proje, i: Islem | null): Proje => { if (!i) throw new Error('işlem kurulamadı'); return I.uygula(p, i, 'ileri'); };
const AYAR: GuzelAyar = { dertler: ['teneke', 'roket'], guc: 60, duzey: true };
const islenmis = (ham: Medya, ek: Partial<Medya> = {}): Medya => ({ ...ham, id: crypto.randomUUID(), tur: 'islenmis', sha256: null, uretim: { islem: 'guzellestir', kaynaklar: [ham.id], param: { lufsHam: -30, lufs: -24 } }, ...ek });
function hazir(): { p: Proje; ham: Medya; belge: SesBelgesi; klip: string } {
  const m = sesMedyasi(48000, 48000, 1), b = I.belgeKur(m), bos = bosProje('x', 48000), p = uygula(bos, I.sesEkle(bos, m, b, 'Kayıt', 'diyalog', 0));
  return { p, ham: m, belge: b, klip: p.klipler[0]!.id };
}
const kur = (x: ReturnType<typeof hazir>, yeni = islenmis(x.ham)): { i: Islem | null; yeni: Medya; belge: SesBelgesi } => { const belge = islenmisBelgeKur(x.belge, yeni); return { yeni, belge, i: islenmisKoy(x.p, [x.klip], [{ hamBelge: x.belge.id, medya: yeni, belge }], AYAR) }; };
const kaynak = (p: Proje, secenek = {}, y: (m: Medya) => string | null = yol): string | undefined => miksGoruntusu(p, 1, y, secenek).klipler[0]?.kaynak;

test('iş sürerken kesilen klibin yeni parçası da işlenir; silinen, ayarı değişen ve istenmeyen klip işlenmez', () => {
  const x = hazir(), m = sesMedyasi(48000), p = uygula(x.p, I.sesEkle(x.p, m, I.belgeKur(m), 'Öteki', 'diyalog', 0)), istenen = new Set([x.klip]), kesik = uygula(p, I.klipBol(p, [x.klip], 24000)), yeniler = kesik.klipler.filter(k => !p.klipler.some(q => q.id === k.id)).map(k => k.id);
  expect(islenecekKlipler(p, p, istenen)).toEqual([x.klip]); expect(yeniler).toHaveLength(1); expect(new Set(islenecekKlipler(p, kesik, istenen))).toEqual(new Set([x.klip, ...yeniler]));
  expect(islenecekKlipler(p, uygula(kesik, I.klipSil(kesik, [x.klip])), istenen)).toEqual(yeniler);
  const ayarli = { ...kesik, klipler: kesik.klipler.map(k => k.id === yeniler[0] ? { ...k, ekler: { [GUZEL_EKI]: { ...AYAR, belge: null } } } : k) } as unknown as Proje; expect(islenecekKlipler(p, ayarli, istenen)).toEqual([x.klip]);
});
test('aynı kaydın başka izdeki, istenmemiş parçası bölünürse yeni parça başkasının ayarını almaz', () => {
  const x = hazir(), ikiye = uygula(x.p, I.klipBol(x.p, [x.klip], 24000)), b = ikiye.klipler.find(k => k.id !== x.klip)!.id, izli = uygula(ikiye, I.izEkle(ikiye, 'Öteki')!), iz = izli.izler.at(-1)!.id;
  const p = { ...izli, klipler: izli.klipler.map(k => k.id === b ? { ...k, iz } : k) }, simdi = uygula(p, I.klipBol(p, [b], 36000));
  expect(simdi.klipler).toHaveLength(3); expect(islenecekKlipler(p, simdi, new Set([x.klip]))).toEqual([x.klip]);
});
test('iş sürerken klip başka ize taşınıp kesilse de, kesilip taşınsa da iki parça işlenir', () => {
  const x = hazir(), istenen = new Set([x.klip]), yeni = (q: Proje): string => q.klipler.find(k => k.id !== x.klip)!.id;
  const tasi = uygula(x.p, I.klipTasiYeniIze(x.p, [x.klip], 0)), tk = uygula(tasi, I.klipBol(tasi, [x.klip], 24000)); expect(islenecekKlipler(x.p, tk, istenen)).toHaveLength(2);
  const kes = uygula(x.p, I.klipBol(x.p, [x.klip], 24000)), kt = uygula(kes, I.klipTasiYeniIze(kes, [yeni(kes)], 0)); expect(islenecekKlipler(x.p, kt, istenen)).toHaveLength(2);
  const uz = uygula(kt, I.klipKirp(kt, yeni(kt), 'bas', 0)), si = uygula(uz, I.klipSil(uz, [x.klip])); expect(islenecekKlipler(x.p, si, istenen)).toEqual([yeni(si)]);
  const iki = uygula(kt, I.klipBol(kt, [x.klip], 12000)); expect(islenecekKlipler(kt, uygula(iki, I.klipTasiYeniIze(iki, [iki.klipler[1]!.id], 0)), istenen)).toHaveLength(2);
});
test('ayar okuma: bozuk ayar yok sayılır, iki mikrofon seçilmez', () => {
  expect(guzelAyarOku(AYAR)).toEqual(AYAR);
  expect(guzelAyarOku({ dertler: ['teneke', 'roket', 'iyi', 'roket'], guc: 0, duzey: false })!.dertler).toEqual(['roket', 'iyi']);
  for (const x of [null, 3, [], {}, { ...AYAR, guc: 101 }, { ...AYAR, guc: NaN }, { ...AYAR, duzey: 1 }, { ...AYAR, dertler: 'x' }, { ...AYAR, dertler: ['../x'] }]) expect(guzelAyarOku(x)).toBeNull();
});
test('işlenmiş ses yeni dosyadan çalar; klibin ham bağı ve ham medya değişmez', () => {
  const x = hazir(), { i, yeni } = kur(x), q = uygula(x.p, i);
  expect(kaynak(x.p)).toBe(x.ham.id); expect(kaynak(q)).toBe(yeni.id);
  expect(q.klipler[0]!.kaynak).toEqual(x.p.klipler[0]!.kaynak);
  expect(q.medya.find(m => m.id === x.ham.id)).toEqual(x.ham);
  expect(klipGuzeli(q.klipler[0]!)).toMatchObject(AYAR);
  expect(kaynak(q, { ham: true })).toBe(x.ham.id);
  expect(ayirGoruntusu(q, false, yol).klipler[0]!.kaynak).toBe(x.ham.id);
  expect(ayirGoruntusu(q, true, yol).klipler[0]!.kaynak).toBe(yeni.id);
});
test('ham hâline dön: kapatıp açınca da çalışır, geri alınır', () => {
  const x = hazir(), k = path.join(kok, 'a'), d = Depo.olustur(k, 'x', 48000);
  d.uygula(I.sesEkle(d.proje, x.ham, x.belge, 'Kayıt', 'diyalog', 0)!);
  const y = { ...x, p: d.proje, klip: d.proje.klipler[0]!.id }, { i, yeni } = kur(y);
  d.uygula(i!); expect(kaynak(d.proje)).toBe(yeni.id); d.kapat();
  const e = Depo.ac(k);
  expect(kaynak(e.proje)).toBe(yeni.id);
  e.uygula(hamaDon(e.proje, [y.klip])!); expect(kaynak(e.proje)).toBe(x.ham.id); expect(e.proje.klipler[0]!.ekler).toBeUndefined();
  expect(hamaDon(e.proje, [y.klip])).toBeNull();
  e.geriAl(); expect(kaynak(e.proje)).toBe(yeni.id);
  e.geriAl(); expect(kaynak(e.proje)).toBe(x.ham.id); expect(e.proje.medya.some(m => m.id === yeni.id)).toBe(true);
  e.yinele(); expect(kaynak(e.proje)).toBe(yeni.id); e.kapat();
  const f = Depo.ac(k); expect(kaynak(f.proje)).toBe(yeni.id); f.kapat();
});
test('başka kaydın işlenmiş sesi, bozuk ek ve kayıp dosya ham sese düşer', () => {
  const x = hazir(), { i, yeni, belge } = kur(x), q = uygula(x.p, i), m2 = sesMedyasi(48000, 48000, 1), b2 = I.belgeKur(m2);
  expect(kaynak(q, {}, m => m.id === yeni.id ? null : m.id)).toBe(x.ham.id);
  const r = { ...q, medya: [...q.medya, m2], belgeler: [...q.belgeler, b2], klipler: q.klipler.map(k => ({ ...k, kaynak: { tur: 'belge' as const, belge: b2.id } })) };
  expect(kaynak(r)).toBe(m2.id);
  expect(kaynak({ ...q, klipler: q.klipler.map(k => ({ ...k, ekler: { [GUZEL_EKI]: { belge: belge.id } } })) })).toBe(x.ham.id);
});
test('boyu, oranı ya da türü farklı dosya kabul edilmez', () => {
  const x = hazir();
  expect(kur(x, islenmis(x.ham, { ses: { ...x.ham.ses!, ornekSayisi: 47999 } })).i).toBeNull();
  expect(kur(x, islenmis(x.ham, { ses: { ...x.ham.ses!, oran: 44100 } })).i).toBeNull();
  expect(kur(x, islenmis(x.ham, { tur: 'acilmis' })).i).toBeNull();
});
test('güç 0: ayar yazılır, ses ham kalır; iz ayarı öteki ekleri bozmaz', () => {
  const x = hazir(), q = uygula(x.p, islenmisKoy(x.p, [x.klip], [], { ...AYAR, guc: 0 }));
  expect(klipGuzeli(q.klipler[0]!)).toMatchObject({ guc: 0, belge: null }); expect(kaynak(q)).toBe(x.ham.id);
  const z = q.izler[0]!, w = { ...q, izler: q.izler.map(i => i.id === z.id ? { ...i, ekler: { 'baska.ek': 1 } } : i) }, a = uygula(w, izGuzelAyari(w, z.id, AYAR));
  expect(guzelAyar(a.izler[0]!)).toEqual(AYAR); expect(a.izler[0]!.ekler!['baska.ek']).toBe(1); expect(izGuzelAyari(a, z.id, AYAR)).toBeNull();
  expect(uygula(a, izGuzelAyari(a, z.id, null)).izler[0]!.ekler).toEqual({ 'baska.ek': 1 });
});
test('bir seste adım yoksa ham kalır, ötekiler işlenir; var olan dosya yeniden eklenmez', () => {
  const x = hazir(), { yeni, belge } = kur(x), m2 = sesMedyasi(48000, 48000, 2), b2 = I.belgeKur(m2), p = uygula(x.p, I.sesEkle(x.p, m2, b2, 'İki', 'diyalog', 0)), l = p.klipler.map(k => k.id), s = { hamBelge: x.belge.id, medya: yeni, belge };
  const q = uygula(p, islenmisKoy(p, l, [s], AYAR, [b2.id])), bak = (r: Proje, b: string): string | null | undefined => klipGuzeli(r.klipler.find(k => k.kaynak.tur === 'belge' && k.kaynak.belge === b)!)?.belge;
  expect(bak(q, x.belge.id)).toBe(belge.id); expect(bak(q, b2.id)).toBeNull();
  expect(bak(uygula(p, islenmisKoy(p, l, [s], AYAR)), b2.id)).toBeUndefined();
  const i = islenmisKoy(uygula(q, hamaDon(q, l)), l, [s], AYAR, [b2.id])!; expect(i.kalici ?? []).toEqual([]);
  expect(hamSes(p, p.klipler.find(k => k.kaynak.tur === 'belge' && k.kaynak.belge === b2.id)!)).toMatchObject({ medya: { id: m2.id }, belge: { id: b2.id } });
  expect(hamSes(p, { ...p.klipler[0]!, kaynak: { tur: 'comp', replik: 'x' } })).toBeNull();
});
test('önce/sonra eşit yükseklikte: yüksek olan kısılır, projeye yazılmaz', () => {
  const x = hazir(), { i, yeni } = kur(x), q = uygula(x.p, i), bak = (taraf: 'once' | 'sonra'): { kaynak: string; kazanc: number } => miksGoruntusu(q, 1, yol, { karsilastirma: { klipler: [x.klip], taraf } }).klipler[0]!;
  expect(bak('once')).toMatchObject({ kaynak: x.ham.id, kazanc: 1 });
  expect(bak('sonra').kaynak).toBe(yeni.id); expect(20 * Math.log10(bak('sonra').kazanc)).toBeCloseTo(-6, 9);
  expect(miksGoruntusu(q, 1, yol, { karsilastirma: { klipler: [], taraf: 'once' } }).klipler[0]).toMatchObject({ kaynak: yeni.id, kazanc: 1 });
});
test('önce/sonra kesik klipte klibin aralığına göre eşitlenir; ölçü yoksa dosyanınkine düşer', () => {
  const x = hazir(), { i, yeni } = kur(x), tam = uygula(x.p, i), q: Proje = { ...tam, klipler: tam.klipler.map(k => ({ ...k, icerikBas: 12000, uzunluk: 24000 })) }, m = (l: { id: string }[]) => new Map(l.map(v => [v.id, v] as const)) as never;
  const a = kiyasAraligi(q, q.klipler[0]!, m(q.belgeler), m(q.medya))!, sorulan: string[] = [], olcu = (id: string, bas: number, son: number): number => { sorulan.push(`${bas}-${son}`); return id === yeni.id ? -20 : -22; };
  const db = (p: Proje, taraf: 'once' | 'sonra', o?: typeof olcu): number => 20 * Math.log10(miksGoruntusu(p, 1, yol, { karsilastirma: { klipler: [x.klip], taraf }, olcu: o }).klipler[0]!.kazanc);
  expect([a.bas, a.son, butunMu(a)]).toEqual([12000, 36000, false]); expect(butunMu(kiyasAraligi(tam, tam.klipler[0]!, m(tam.belgeler), m(tam.medya))!)).toBe(true);
  expect(db(q, 'sonra', olcu)).toBeCloseTo(-2, 9); expect(db(q, 'once', olcu)).toBeCloseTo(0, 9); expect(new Set(sorulan)).toEqual(new Set(['12000-36000']));
  expect(db(q, 'sonra')).toBeCloseTo(-6, 9); sorulan.length = 0; expect(db(tam, 'sonra', olcu)).toBeCloseTo(-6, 9); expect(sorulan).toEqual([]);
});
test('yarım kalmış işlenmiş dosya yok sayılır, ham çalar', () => {
  const x = hazir(), d = Depo.olustur(path.join(kok, 'yarim'), 'x', 48000), y: Medya = { ...islenmis(x.ham), boy: 400, konum: { tur: 'proje', yol: 'medya/islenmis/a.wav' } }, h: Medya = { ...y, tur: 'acilmis' }, f = path.join(d.klasor, 'medya', 'islenmis', 'a.wav');
  vi.useFakeTimers({ toFake: ['performance'] });
  try {
    expect(d.yolCoz(y)).toBeNull(); fs.writeFileSync(f, Buffer.alloc(400)); expect(d.yolCoz(y)).toBe(f);
    vi.advanceTimersByTime(60); expect(d.yolCoz(y)).toBe(f); expect(d.yolCoz(y)).toBe(f);
    fs.truncateSync(f, 200); vi.advanceTimersByTime(3000); expect(d.yolCoz(y)).toBeNull(); expect(d.yolCoz(h)).toBe(f);
    fs.rmSync(f); vi.advanceTimersByTime(51); expect(d.yolCoz(y)).toBeNull(); expect(d.yolCoz(h)).toBeNull();
  } finally { vi.useRealTimers(); d.kapat(); }
});
test('notlar hangi ses olduğunu söyler', () => {
  const izler = ['Ses 1', 'Ses 2', 'Ses 3', 'Ses 4', 'Ses 5'].map((ad, i) => ({ id: `z${i}`, ad })), k = (iz: number, ...l: number[]) => l.map(n => ({ iz: `z${iz}`, kayit: `k${iz}-${n}` })), n = (metin: string, l: { iz: string; kayit: string }[]) => l.map(x => ({ metin, ...x }));
  expect(notYazilari(n('Atlandı.', k(0, 1, 2)), k(0, 1, 2), izler)).toEqual(['Atlandı.']);
  expect(notYazilari(n('Atlandı.', k(0, 1, 2)), k(0, 1, 2, 3), izler)).toEqual(['Ses 1 (3 kayıttan 2): Atlandı.']);
  expect(notYazilari([...n('Atlandı.', [...k(0, 1), ...k(1, 1)]), ...n('Kısık.', k(1, 1))], [...k(0, 1, 2), ...k(1, 1), ...k(2, 1)], izler)).toEqual(['Ses 1 (2 kayıttan 1), Ses 2: Atlandı.', 'Ses 2: Kısık.']);
  expect(notYazilari(n('Atlandı.', izler.flatMap((_, i) => k(i, 1))), izler.flatMap((_, i) => k(i, 1)), izler)).toEqual(['Ses 1, Ses 2, Ses 3 ve 2 ses daha: Atlandı.']);
});
test('zincir: yalnız fader öncesi, sıralı; hepsi kapalıysa zincir yok', () => {
  const e = (tur: string, ek = {}) => ({ id: crypto.randomUUID(), tur, surum: 1, acik: true, karisim: 1, konum: 'faderOnce' as const, param: { esik: -20, 'tam-tara': true, not: 'x' }, ...ek });
  expect(zincirKur([])).toEqual([]); expect(zincirKur([e('kompresor', { acik: false })])).toEqual([]);
  expect(zincirKur([e('kompresor', { acik: false }), e('yanki', { konum: 'faderSonra' }), e('limiter', { karisim: 0.5 })])).toEqual([
    { kimlik: 'kompresor', etkin: false, karisim: 1, ayar: { esik: -20, 'tam-tara': 1 } }, { kimlik: 'limiter', etkin: true, karisim: 0.5, ayar: { esik: -20, 'tam-tara': 1 } }]);
  const { p } = hazir(), g = miksGoruntusu({ ...p, izler: p.izler.map(z => ({ ...z, efektler: [e('limiter')] })), master: { ...p.master, efektler: [e('limiter')] } }, 1, yol);
  expect(g.izler[0]).toMatchObject({ id: p.izler[0]!.id, zincir: [{ kimlik: 'limiter' }] }); expect(g.anaZincir).toHaveLength(1);
});
