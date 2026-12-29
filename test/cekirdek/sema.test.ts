import { expect, test } from 'vitest';
import type { ResonaDosyasi, Proje } from '../../src/ortak/proje.ts';
import { bosProje } from '../../src/cekirdek/bosProje.ts';
import { islemKur, uygula } from '../../src/cekirdek/islemler.ts';
import { islemOku, projeOku, projeYaz, SemaHatasi } from '../../src/cekirdek/sema.ts';
import { dosyaAdi, medyaYoluGecerli } from '../../src/cekirdek/yol.ts';
import { rast, rastgeleIslem, sec, tam, yeni } from './uretec.ts';

const u8 = (x: unknown): Uint8Array => new TextEncoder().encode(typeof x === 'string' ? x : JSON.stringify(x));
const sar = (proje: Proje, ek: object = {}): ResonaDosyasi => ({ bicim: 'resona-proje', surum: [1, 0], gerekenler: [], nesil: 1, oncekiOzet: null, yazan: 'x', yazildi: '', proje, ...ek });
function dolu(tohum = 5, n = 400): Proje { const r = rast(tohum); let p: Proje = bosProje('Dolu', 48000); for (let i = 0; i < n; i++) { const x = rastgeleIslem(r, p); if (x) p = uygula(p, x, 'ileri'); } return p; }

test('medya yolu: 3 iyi kabul, 40 kötü ret', () => {
  for (const y of ['medya/kayit/a.wav', 'medya/ice-alinan/Ağır ses (2).flac', 'medya/video/x.y.MP4']) expect(medyaYoluGecerli(y), y).toBe(true);
  const kotu: unknown[] = ['', 'a.wav', 'medya', 'medya/', 'medya/a', '/medya/a.wav', 'medya//a.wav', 'medya/../a.wav', 'medya/./a.wav', '../medya/a.wav', 'medya/..../a.wav', 'medya\\a.wav', 'medya/..\\..\\a.wav', 'C:a.wav', 'C:/medya/a.wav', 'medya/C:/a.wav',
    '//sunucu/pay/a.wav', '\\\\sunucu\\pay\\a.wav', '\\\\?\\C:\\a.wav', 'medya/a.wav:gizli.wav', 'medya/a.wav::$DATA', 'medya/NUL.wav', 'medya/con.wav', 'medya/COM¹.wav', 'medya/aux/a.wav', 'medya/lpt1.x.wav', 'medya/CONIN$.wav', 'medya/a.wav ', 'medya/a.wav.', 'medya/a /b.wav',
    'medya/a\u202egnp.wav', 'medya/a\0.wav', 'medya/s\u0327.wav', 'medya/a.exe', 'medya/a.m3u8', 'medya/a.wav?', 'medya/*.wav', 'medya/' + 'a'.repeat(240) + '.wav', 5, null, ['medya/a.wav'], { toString: () => 'medya/a.wav' }];
  for (const y of kotu) expect(medyaYoluGecerli(y), String(y)).toBe(false);
  expect(dosyaAdi('Bölüm: 3 / "son"?')).toBe('Bölüm 3 son'); expect(dosyaAdi('NUL')).toBe('Proje'); expect(dosyaAdi('../..')).toBe('Proje'); expect(dosyaAdi('a. ')).toBe('a');
});
test('kötü niyetli proje reddedilir', () => {
  const p = dolu(), j = JSON.stringify(sar(p)), kir = (f: (d: any) => void): Uint8Array => { const d = JSON.parse(j); f(d); return u8(d); };
  const kotu: [string, Uint8Array][] = [
    ['dev konum', kir(d => d.proje.klipler[0].bas = 1e300)], ['kesirli', kir(d => d.proje.klipler[0].bas = 0.5)], ['sınır üstü', kir(d => d.proje.klipler[0].bas = 5e10)], ['eksi uzunluk', kir(d => d.proje.klipler[0].uzunluk = -1)], ['sonsuz', u8(j.replace(/"uzunluk":\d+/, '"uzunluk":1e999'))],
    ['null kazanç', kir(d => d.proje.klipler[0].kazanc = null)], ['+100 dB', kir(d => d.proje.izler[0].kazanc = 100)], ['dizge sayı', kir(d => d.proje.klipler[0].bas = '5')], ['pan', kir(d => d.proje.izler[0].pan = 9)], ['payda 0', kir(d => d.proje.zamanKodu.hiz.payda = 0)], ['oran', kir(d => d.proje.oran = 1)],
    ['yol kaçışı', kir(d => d.proje.medya[0].konum.yol = '../../gizli.wav')], ['UNC', kir(d => d.proje.medya[0].konum.yol = '//kotu/pay/a.wav')], ['aynı kimlik', kir(d => d.proje.klipler.push(d.proje.klipler[0]))], ['kimlik değil', kir(d => d.proje.klipler[0].id = '__proto__')],
    ['dizi yerine nesne', kir(d => d.proje.klipler = { length: 1 })], ['eksik alan', kir(d => delete d.proje.master)], ['kanal 1e9', kir(d => d.proje.medya.find((m: any) => m.ses).ses.kanal = 1e9)], ['uzun metin', kir(d => d.proje.ad = 'x'.repeat(70_000))], ['10.001 replik', kir(d => d.proje.replikler = Array.from({ length: 10_001 }, () => ({ ...d.proje.replikler[0], id: yeni() })))],
    ['başka biçim', kir(d => d.bicim = 'x')], ['JSON değil', u8('{')], ['derin', u8('['.repeat(100_000))], ['derin artık', kir(d => { let x: any = 1; for (let i = 0; i < 40; i++) x = { x }; d.x = x; })], ['bozuk UTF-8', new Uint8Array([34, 0xff, 34])], ['null', u8('null')]];
  for (const [ad, b] of kotu) expect(() => projeOku(b), ad).toThrow(SemaHatasi);
  expect(projeOku(u8(j)).dosya.proje).toEqual(p);
});
test('__proto__ ve bilinmeyen alanlar: modele girmez, prototip kirlenmez, kimliğe göre geri yazılır', () => {
  const p = dolu(), k = p.klipler[1]!, z = p.izler[0]!;
  let j = JSON.stringify(sar(p));
  j = j.replace(`"id":"${k.id}",`, `"id":"${k.id}","__proto__":{"kirli":1},"titresim":{"hiz":[1,2]},`).replace('{"bicim"', '{"gelecek":"ğ","bicim"').replace(`"id":"${z.id}",`, `"id":"${z.id}","constructor":{"prototype":{"kirli":1}},`);
  const o = projeOku(u8(j));
  expect(({} as any).kirli).toBeUndefined(); expect(o.dosya.proje).toEqual(p); expect(o.artiklar).toHaveLength(4);
  const ters = { ...o.dosya, proje: { ...p, klipler: p.klipler.toReversed() } }, y = projeYaz(ters, o.artiklar);
  expect(y.dusen).toBe(0); expect(({} as any).kirli).toBeUndefined();
  const d = JSON.parse(new TextDecoder().decode(y.bayt)), v = d.proje.klipler.find((x: any) => x.id === k.id);
  expect(v.titresim).toEqual({ hiz: [1, 2] }); expect(Object.hasOwn(v, '__proto__')).toBe(true); expect(d.gelecek).toBe('ğ');
  expect(projeOku(y.bayt).artiklar).toHaveLength(4);
  expect(projeYaz({ ...o.dosya, proje: { ...p, klipler: [] } }, o.artiklar).dusen).toBe(2);
});
test('sürüm: yeni ara sürüm açılır, yeni ana sürüm ve bilinmeyen gereken yalnız bakılır', () => {
  const p = dolu(1, 50);
  expect(projeOku(u8(sar(p, { surum: [1, 9] }))).salt).toBeNull(); expect(projeOku(u8(sar(p, { surum: [2, 0] }))).salt).toContain('daha yeni'); expect(projeOku(u8(sar(p, { gerekenler: ['klip.titresim'] }))).salt).toContain('klip.titresim');
  try { projeOku(u8({ ...sar(p), surum: [2, 0], proje: {} })); expect.unreachable(); } catch (h) { expect((h as SemaHatasi).yeniSurum).toBe(true); }
});
test('eksik ve döngülü başvurular onarılır, söylenir', () => {
  const p = structuredClone(dolu()), a = yeni(), b = yeni(), bus = (id: string, cikis: string) => { const { rol: _r, karakter: _k, girisKanallari: _g, ...s } = p.izler[0]!; return { ...s, id, cikis }; };
  p.buslar = [bus(a, b), bus(b, a)]; p.izler[0]!.cikis = a; p.izler[1]!.karakter = yeni(); p.klipler[0]!.iz = yeni(); p.replikler[0]!.karakter = yeni(); p.belgeler[0]!.onceki = p.belgeler[1]!.id; p.belgeler[1]!.onceki = p.belgeler[0]!.id; p.klipler[1]!.kaynak = { tur: 'belge', belge: yeni() };
  const o = projeOku(u8(sar(p))), q = o.dosya.proje;
  expect(o.uyarilar).toHaveLength(5); expect(q.izler.at(-1)!.ad).toBe('Kurtarılanlar'); expect(q.klipler[0]!.iz).toBe(q.izler.at(-1)!.id); expect(q.klipler).toHaveLength(p.klipler.length);
  expect(q.karakterler.at(-1)!.ad).toBe('Bilinmeyen'); expect(q.izler[1]!.karakter).toBeNull();
  for (const x of [...q.buslar, ...q.izler]) { let c = x.cikis; for (let i = 0; i < 40 && c !== q.master.id; i++) c = q.buslar.find(y => y.id === c)!.cikis; expect(c).toBe(q.master.id); }
  expect(projeOku(u8(sar(q))).uyarilar).toHaveLength(1);
});
test('işlem denetimi: kötü alan, tablo, kimlik ve değer reddedilir; __proto__ alan adı olamaz', () => {
  const p = dolu(2, 200), k = p.klipler[0]!, i = (d: object) => ({ ad: 'x', geri: [], ileri: [d] });
  for (const d of [{ tablo: 'klipler', id: k.id, alan: '__proto__', deger: {} }, { tablo: 'klipler', id: k.id, alan: 'constructor', deger: {} }, { tablo: 'klipler', id: k.id, alan: 'id', deger: yeni() }, { tablo: '__proto__', id: k.id, deger: null }, { tablo: 'toString', id: k.id, deger: null }, { tablo: 'proje', id: p.id, alan: 'klipler', deger: [] },
    { tablo: 'proje', id: p.id, alan: 'oran', deger: 44100 }, { tablo: 'proje', id: p.id, deger: null }, { tablo: 'klipler', id: k.id, alan: 'bas', deger: 1e99 }, { tablo: 'klipler', id: k.id, alan: 'bas', deger: null }, { tablo: 'klipler', id: yeni(), deger: k }, { tablo: 'klipler', id: k.id, deger: { ...k, iz: 'x' } }, { tablo: 'klipler', id: k.id, alan: 'bas' }, null, 5])
    expect(() => islemOku(i(d as object)), JSON.stringify(d)?.slice(0, 80)).toThrow(SemaHatasi);
  expect(() => islemKur(p, 'x', [{ tablo: 'klipler', id: k.id, alan: 'iz', deger: yeni() }])).toThrow();
  const temiz = islemOku({ ...i({ tablo: 'klipler', id: k.id, deger: JSON.parse(JSON.stringify(k).replace('{', '{"__proto__":{"a":1},"fazla":1,')) }), fazla: 1 });
  expect(temiz.ileri[0]!.deger).toEqual(k); expect(Object.keys(temiz)).toEqual(['ad', 'geri', 'ileri']);
});
test('3.000 rastgele bozulmuş proje: ya SemaHatasi ya da yeniden okunabilen proje', () => {
  const r = rast(8), j = u8(sar(dolu(3, 60))); let ret = 0;
  const deger = ['null', '-1', '1e308', '[]', '{}', '""', '"-inf"', '0.1', 'true', '{"__proto__":{"kirli":1}}'], s = new TextDecoder().decode(j);
  for (let n = 0; n < 3000; n++) {
    let b: Uint8Array;
    if (n % 2) { b = j.slice(); for (let i = tam(r, 1, 3); i--;) b[tam(r, 0, b.length - 1)] = tam(r, 32, 126); }
    else { const y = [...s.matchAll(/:("[^"]*"|-?\d+|null|true|false)/g)], m = sec(r, y); b = u8(s.slice(0, m.index! + 1) + sec(r, deger) + s.slice(m.index! + m[0].length)); }
    try { const o = projeOku(b); projeOku(projeYaz(o.dosya, o.artiklar).bayt); } catch (h) { if (!(h instanceof SemaHatasi)) throw h; ret++; }
  }
  expect(ret).toBeGreaterThan(500); expect(({} as any).kirli).toBeUndefined();
});
