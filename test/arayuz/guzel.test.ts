import { describe, expect, it } from 'vitest';
import type { EfektBilgisi, EfektParametresi, GuzelAyar } from '../../src/ortak/sozlesme.ts';
import type { Efekt, Proje } from '../../src/ortak/proje.ts';
import { DERTLER } from '../../src/ortak/sozlesme.ts';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { islenmisBelgeKur, islenmisKoy, izGuzelAyari } from '../../src/cekirdek/guzellestir.ts';
import { belgeKur, klipBol, klipTasiYeniIze, sesEkle, uygula } from '../../src/cekirdek/islemler.ts';
import { anaSinirlayici, anaSinirlayiciKoy, zincirKur } from '../../src/cekirdek/miks.ts';
import { projeOku, projeYaz } from '../../src/cekirdek/sema.ts';
import * as g from '../../src/arayuz/mantik/guzel.ts';

const AYAR: GuzelAyar = { dertler: ['idare', 'banyo'], guc: 50, duzey: false };
const medya = (tur: 'iceAlinan' | 'islenmis' = 'iceAlinan') => ({ id: crypto.randomUUID(), ad: 'ses', konum: { tur: 'proje' as const, yol: `medya/${tur}/${crypto.randomUUID()}.wav` }, boy: 4000, sha256: null, tur, ses: { oran: 48000, kanal: 1, ornekSayisi: 960, depo: 'f32' as const } });
function kur(n = 2): Proje {
  let p = bosProje('Deneme', 48000);
  for (let i = 0; i < n; i++) { const m = medya(); p = uygula(p, sesEkle(p, m, belgeKur(m), `Ses ${i}`, i === 2 ? 'muzik' : 'diger', i * 2000)!, 'ileri'); }
  return p;
}
const isle = (p: Proje, iz: string, ayar: GuzelAyar): Proje => {
  const l = p.klipler.filter(k => k.iz === iz), s = l.map(k => { const b = p.belgeler.find(x => x.id === (k.kaynak as { belge: string }).belge)!, m = medya('islenmis'); return { hamBelge: b.id, medya: m, belge: islenmisBelgeKur(b, m) }; });
  return uygula(p, islenmisKoy(p, l.map(k => k.id), s, ayar)!, 'ileri');
};
const prm = (ek: Partial<EfektParametresi>): EfektParametresi => ({ kimlik: 'x', ad: 'X', birim: '', enaz: 0, encok: 1, varsayilan: 0, tur: 'sayi', duzeltme: false, secenekler: [], ...ek });
const KOMP: EfektBilgisi = { kimlik: 'kompresor', ad: 'Kompresör', grup: 'Dengele', yetenek: ['canli'], parametreler: [prm({ kimlik: 'esik', enaz: -60, encok: 0, varsayilan: -12 }), prm({ kimlik: 'makyaj', enaz: -30, encok: 30, varsayilan: 9 })] };

describe('dertler', () => {
  it('her derdin tek cümlesi var, 60 harfi geçmez', () => { for (const d of DERTLER) { expect(g.DERT_CUMLESI[d.kimlik].length).toBeGreaterThan(10); expect(g.DERT_CUMLESI[d.kimlik].length).toBeLessThanOrEqual(60); } });
  it('mikrofonlar birbirini dışlar, ötekiler kalır', () => {
    const a = g.dertCevir(AYAR, 'teneke');
    expect(a.dertler).toEqual(['teneke', 'banyo']);
    expect(g.dertCevir(a, 'teneke').dertler).toEqual(['banyo']);
    expect(g.dertCevir(a, 'yilan').dertler).toEqual(['teneke', 'banyo', 'yilan']);
  });
  it('boş ayar', () => { expect(g.ayarBos({ ...AYAR, guc: 0 })).toBe(true); expect(g.ayarBos({ dertler: [], guc: 50, duzey: true })).toBe(false); });
});

describe('ses hâli', () => {
  it('ham, hazır, değişti', () => {
    let p = kur();
    const id = g.sesler(p)[0]!.id, iz = () => p.izler.find(z => z.id === id)!;
    expect(g.sesHali(p, iz())).toMatchObject({ hal: 'ham', bekleyen: [], islenmis: [] });
    p = uygula(p, izGuzelAyari(p, id, AYAR)!, 'ileri');
    expect(g.sesHali(p, iz())).toMatchObject({ hal: 'ham', islenmis: [] });
    expect(g.sesHali(p, iz()).bekleyen).toHaveLength(1);
    p = isle(p, id, AYAR);
    expect(g.sesHali(p, iz())).toMatchObject({ hal: 'hazir', bekleyen: [] });
    expect(g.sesHali(p, iz()).islenmis).toHaveLength(1);
    p = uygula(p, izGuzelAyari(p, id, { ...AYAR, guc: 70 })!, 'ileri');
    expect(g.sesHali(p, iz()).hal).toBe('degisti');
    p = uygula(p, izGuzelAyari(p, id, { ...AYAR, dertler: [] })!, 'ileri');
    expect(g.sesHali(p, iz()).bekleyen).toHaveLength(1);
  });
  it('yeni kayıt, kayıp dosya ve değişen ayar ayrı söylenir', () => {
    let p = kur(1);
    const id = g.sesler(p)[0]!.id, iz = () => p.izler.find(z => z.id === id)!, yazi = (kayip: string[] = []) => { const h = g.sesHali(p, iz(), kayip); return [h.neden, g.sesYazisi(h, g.izAyari(p, iz()), false), g.guzelIpucu(h, g.izAyari(p, iz()), false)]; };
    p = uygula(p, izGuzelAyari(p, id, AYAR)!, 'ileri'); expect([yazi()[1], g.hamKalan(p, iz())]).toEqual(['Ham ses, ayar uygulanmadı', 1]); p = isle(p, id, AYAR);
    expect([g.sesHali(p, iz()).neden, g.hamKalan(p, iz())]).toEqual([null, 0]);
    const m = p.medya.find(x => x.tur === 'islenmis')!.id, h = g.sesHali(p, iz(), [m]);
    expect(h).toMatchObject({ hal: 'degisti', neden: 'kayip', islenmis: [] }); expect(h.bekleyen).toHaveLength(1); expect(g.hamKalan(p, iz(), [m])).toBe(1); expect(yazi([m])[1]).toContain('kayıp');
    const y = medya(); p = uygula(p, sesEkle(p, y, belgeKur(y), 'x', 'diger', 9000)!, 'ileri'); p = { ...p, klipler: p.klipler.map(k => ({ ...k, iz: id })) };
    expect(yazi()).toEqual(['yeni', '1 yeni kayıt daha ham', 'Yeni kayıt daha ham. Uygula’ya bas, o da işlensin.']); expect(g.hamKalan(p, iz())).toBe(1);
    p = uygula(p, izGuzelAyari(p, id, { ...AYAR, guc: 70 })!, 'ileri');
    expect(yazi().slice(0, 2)).toEqual(['ayar', 'Ayar değişti, uygulanmadı']); expect(g.hamKalan(p, iz())).toBe(1);
  });
  it('işin klibi ayarsız ize taşınmışsa orada ham kalan parçası sayılır', () => {
    let p = kur(1); const k = p.klipler[0]!.id; p = uygula(p, klipBol(p, [k], p.klipler[0]!.bas + 100)!, 'ileri'); const b = p.klipler.find(x => x.id !== k)!.id;
    p = uygula(p, klipTasiYeniIze(p, [k, b], 0)!, 'ileri'); const iz = p.klipler.find(x => x.id === k)!.iz; expect(g.hamKalan(p, p.izler.find(z => z.id === iz)!)).toBe(0); expect(g.isinHami(p, new Set())).toBe(0);
    const isli = (l: string[]) => ({ ...p, klipler: p.klipler.map(x => l.includes(x.id) ? { ...x, ekler: { 'resona.guzellestir': { ...AYAR, belge: null } } } : x) }) as unknown as typeof p;
    expect(g.isinHami(isli([k]), new Set([k]))).toBe(1); expect(g.isinHami(isli([k, b]), new Set([k]))).toBe(0);
  });
  it('işlenmiş ses ayarsız ize geçince ayarı da gelir; seçim elle kaldırılınca ham denir', () => {
    let p = kur(1); const id = g.sesler(p)[0]!.id; p = isle(uygula(p, izGuzelAyari(p, id, AYAR)!, 'ileri'), id, AYAR);
    p = uygula(p, klipTasiYeniIze(p, [p.klipler[0]!.id], 0)!, 'ileri'); const iz = () => p.izler.find(z => z.id === p.klipler[0]!.iz)!; expect(iz().id).not.toBe(id);
    expect(g.izAyari(p, iz())).toEqual(AYAR); expect(g.sesHali(p, iz())).toMatchObject({ hal: 'hazir', bekleyen: [] });
    p = uygula(p, izGuzelAyari(p, iz().id, { ...AYAR, dertler: [] })!, 'ileri'); expect(g.sesHali(p, iz())).toMatchObject({ hal: 'degisti', neden: 'ayar' });
  });
  it('susturulmuş ses kendiliğinden seçilmez, istenirse seçilir', () => {
    const p = kur(), [a, b] = g.sesler(p), q = { ...p, izler: p.izler.map(z => z.id === a!.id ? { ...z, sustur: true } : z) };
    expect([g.seciliSes(p, null)!.id, g.seciliSes(q, null)!.id, g.seciliSes(q, a!.id)!.id]).toEqual([a!.id, b!.id, a!.id]);
    expect(g.seciliSes({ ...q, izler: q.izler.map(z => ({ ...z, sustur: true })) }, null)!.id).toBe(a!.id);
  });
  it('güç 0 yazıları ve düzey ipucu', () => {
    const p = kur(1), h = g.sesHali(p, g.sesler(p)[0]!), S = { ...AYAR, guc: 0 }, y = (hal: 'ham' | 'hazir' | 'degisti', a: GuzelAyar, oteki = false) => g.guzelIpucu({ ...h, hal, neden: hal === 'degisti' ? 'ayar' : null }, a, oteki);
    for (const hal of ['ham', 'degisti'] as const) { expect(y(hal, S)).toMatch(/^Güç 0/); expect(y(hal, { ...S, duzey: true })).toMatch(/^Güç 0, yalnız düzey/); }
    expect(y('degisti', { ...AYAR, dertler: [] })).toMatch(/^Seçimi kaldırdın/); expect(y('ham', { ...AYAR, dertler: [] })).toBe('Yukarıdan bir dert seç.');
    expect(g.sesYazisi({ ...h, hal: 'hazir' }, { ...S, duzey: true }, false)).toBe('Düzeyi toplanır');
    expect(y('hazir', { ...AYAR, duzey: true }, true)).toContain('Öteki seslerde de'); expect(y('hazir', { ...AYAR, duzey: true })).toContain('karşılaştır'); expect(y('hazir', AYAR, true)).toContain('karşılaştır');
  });
  it('hepsine: yalnız konuşma izleri, müzik kalır', () => {
    let p = kur(3);
    const z = g.sesler(p)[0]!;
    expect(g.oyuncuSesleri(p)).toHaveLength(2);
    p = uygula(p, izGuzelAyari(p, z.id, AYAR)!, 'ileri');
    p = uygula(p, g.hepsininAyari(p, p.izler.find(x => x.id === z.id)!)!, 'ileri');
    expect(g.sesler(p).map(x => g.izAyari(p, x).dertler.length)).toEqual([2, 2, 0]);
    expect(g.hepsininAyari(p, p.izler.find(x => x.id === z.id)!)).toBeNull();
  });
  it('ham hâline dön tek işlemdir, geri alınır, kaynak değişmez', () => {
    let p = kur();
    const id = g.sesler(p)[0]!.id, iz = () => p.izler.find(z => z.id === id)!, kaynak = JSON.stringify(p.klipler.map(k => k.kaynak));
    expect(g.tamHam(p, iz())).toBeNull();
    p = isle(p, id, AYAR);
    p = { ...p, izler: p.izler.map(z => z.id === id ? { ...z, efektler: g.efektKoy([], KOMP, {}) } : z) };
    const i = g.tamHam(p, iz())!, q = uygula(p, i, 'ileri');
    expect(g.hamMi(p, iz())).toBe(false);
    expect(g.hamMi(q, q.izler.find(z => z.id === id)!)).toBe(true);
    expect(JSON.stringify(q.klipler.map(k => k.kaynak))).toBe(kaynak);
    expect(uygula(q, i, 'geri')).toEqual(p);
  });
  it('komşu ses uçta durur', () => { const p = kur(), l = g.sesler(p); expect(g.komsuSes(p, l[0]!.id, 1)!.id).toBe(l[1]!.id); expect(g.komsuSes(p, l[1]!.id, 1)!.id).toBe(l[1]!.id); });
  it('dinleme yeri', () => {
    const l = [{ bas: 100, uzunluk: 50 }, { bas: 300, uzunluk: 50 }];
    expect([g.dinlemeYeri(l, 120, 5), g.dinlemeYeri(l, 148, 5), g.dinlemeYeri(l, 200, 5), g.dinlemeYeri(l, 900, 5), g.dinlemeYeri([], 0, 5)]).toEqual([120, 300, 300, 100, null]);
  });
});

describe('ayrıntı', () => {
  it('efekt yerine girer, kapanınca zincir boşalır', () => {
    const suz: Efekt = { id: 'a', tur: 'klasik-suzgec', surum: 1, acik: true, karisim: 1, konum: 'faderOnce', param: {} }, eq: Efekt = { ...suz, id: 'b', tur: 'bas-tiz' };
    const l = g.efektKoy([suz, eq], KOMP, { acik: true }, { makyaj: 0 });
    expect(l.map(e => e.tur)).toEqual(['klasik-suzgec', 'kompresor', 'bas-tiz']);
    expect(l[1]!.param).toEqual({ esik: -12, makyaj: 0 });
    expect(g.kismaSirasi(l, 'kompresor')).toBe(1);
    const k = g.efektKoy(g.efektKoy([], KOMP, {}), KOMP, { acik: false, param: { esik: -20 } });
    expect(k).toHaveLength(1);
    expect(k[0]!.param['esik']).toBe(-20);
    expect(zincirKur(k)).toEqual([]);
  });
  it('sürgü yeri gidip gelir', () => {
    for (const [x, l] of [[prm({ enaz: 10, encok: 20000, birim: 'Hz' }), [10, 80, 1000, 20000]], [prm({ enaz: -60, encok: 0, birim: 'dB' }), [-60, -12.5, 0]], [prm({ enaz: 1, encok: 10, tur: 'tam' }), [1, 2, 10]], [prm({ enaz: 1, encok: 100, birim: ':1' }), [1, 4, 100]]] as const) for (const v of l) expect(g.yerdenParam(x, g.paramYeri(x, v))).toBeCloseTo(v, 6);
  });
  it('yazılar', () => {
    expect(g.paramYaz(prm({ birim: 'dB', enaz: -30, encok: 30 }), 3.5)).toBe('+3,5 dB');
    expect(g.paramYaz(prm({ birim: 'Hz' }), 1500)).toBe('1,5 kHz');
    expect(g.paramYaz(prm({ birim: ':1' }), 4)).toBe('4:1');
  });
  it('sınırlayıcı ana çıkışa −1 dB ile girer ve proje dosyasından geri okunur', () => {
    let p = kur();
    p = uygula(p, anaSinirlayiciKoy(p, true)!, 'ileri');
    expect(p.master.efektler[0]!.param).toMatchObject({ esik: -1, tavan: -1 });
    expect(anaSinirlayici(projeOku(projeYaz({ bicim: 'resona-proje', surum: [1, 0], gerekenler: [], nesil: 1, oncekiOzet: null, yazan: '', yazildi: '', proje: p }, []).bayt).dosya.proje)?.acik).toBe(true);
    p = uygula(p, anaSinirlayiciKoy(p, false)!, 'ileri');
    expect(zincirKur(p.master.efektler)).toEqual([]);
  });
});

describe('ses yüksekliği', () => {
  it('düz dille', () => {
    expect(g.yukseklikCumlesi(null, 0, false)).toBeNull();
    expect(g.yukseklikCumlesi(-14.2, -1, false)).toEqual({ iyi: true, yazi: 'Ses yüksekliği YouTube için uygun. Ölçülen: −14,2 LUFS.' });
    expect(g.yukseklikCumlesi(-14.2, 0, false)!.iyi).toBe(false);
    expect(g.yukseklikCumlesi(-9, -1, true)!.yazi).toContain('yüksek');
    expect(g.yukseklikCumlesi(-19, -1, true)!.yazi).toContain('kısık');
    expect(g.yukseklikCumlesi(-23, -1, true)!.yazi).toContain('Televizyon');
  });
});
