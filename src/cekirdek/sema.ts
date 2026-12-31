import type { Alim, Altyazi, Bus, Db, ResonaDosyasi, Efekt, Fade, Gonderim, Isaret, Iz, Json, Karakter, Kimlik, Klip, Konum, Master, Medya, Nokta, Otomasyon, Proje, Replik, SesBelgesi, Serit, Varlik, Video } from '../ortak/proje.ts';
import type { Degisiklik, Islem } from '../ortak/sozlesme.ts';
import { eskiAdlar, medyaYoluGecerli } from './yol.ts';

export const SURUM: [number, number] = [1, 0];
export const EN_COK_DOSYA = 256 * 1024 * 1024;
const EN_COK_DERINLIK = 32, EN_COK_ARTIK = 8 * 1024 * 1024, EN_COK_ORNEK = 4e10, EN_COK_NOKTA = 1_000_000;

export class SemaHatasi extends Error { override name = 'SemaHatasi'; yeniSurum = false; }
type Adim = string | { id: Kimlik } | { sira: number; boy: number };
export interface Artik { yol: Adim[]; ham: string }

interface Yol { ust: Yol | null; ad: Adim }
interface Baglam { artiklar: Artik[]; artikBayt: number; nokta: number }
export type Oku<T> = (x: unknown, b: Baglam, yol: Yol | null) => T;

const adimlar = (y: Yol | null): Adim[] => { const c: Adim[] = []; for (; y; y = y.ust) c.push(y.ad); return c.reverse(); };
const yolMetni = (y: Yol | null): string => adimlar(y).map(a => typeof a === 'string' ? a : 'id' in a ? `[${a.id.slice(0, 8)}]` : `[${a.sira}]`).join('.').slice(0, 200);
const ret = (y: Yol | null, neden: string): never => { throw new SemaHatasi(`${yolMetni(y) || 'dosya'}: ${neden}`); };
const koy = (o: object, ad: string, deger: unknown): void => { Object.defineProperty(o, ad, { value: deger, enumerable: true, writable: true, configurable: true }); };
const nesneMi = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);

const metin = (enCok = 65536): Oku<string> => (x, _b, y) => typeof x === 'string' && x.length <= enCok ? x : ret(y, 'metin geçersiz ya da çok uzun');
const sayi = (alt: number, ust: number): Oku<number> => (x, _b, y) => typeof x === 'number' && Number.isFinite(x) && x >= alt && x <= ust ? x + 0 : ret(y, 'sayı geçersiz');
const tam = (alt: number, ust: number): Oku<number> => (x, _b, y) => typeof x === 'number' && Number.isSafeInteger(x) && x >= alt && x <= ust ? x + 0 : ret(y, 'tamsayı geçersiz');
const ornek = tam(-EN_COK_ORNEK, EN_COK_ORNEK), uzunluk = tam(0, EN_COK_ORNEK);
const mantik: Oku<boolean> = (x, _b, y) => typeof x === 'boolean' ? x : ret(y, 'doğru/yanlış değeri geçersiz');
const secenek = <const T extends readonly (string | number)[]>(...s: T): Oku<T[number]> => (x, _b, y) => (s as readonly unknown[]).includes(x) ? x as T[number] : ret(y, 'tanınmayan değer');
const KIMLIK = /^[0-9a-f-]{36}$/;
const kimlik: Oku<Kimlik> = (x, _b, y) => typeof x === 'string' && KIMLIK.test(x) ? x : ret(y, 'kimlik geçersiz');
const renk: Oku<string> = (x, _b, y) => typeof x === 'string' && /^#[0-9A-Fa-f]{6}$/.test(x) ? x : ret(y, 'renk geçersiz');
const db: Oku<Db> = (x, _b, y) => x === '-inf' ? x : typeof x === 'number' && x >= -144 && x <= 48 ? x + 0 : ret(y, 'düzey geçersiz');
const pan = sayi(-1, 1);
const nul = <T>(f: Oku<T>): Oku<T | null> => (x, b, y) => x === null ? null : f(x, b, y);
const istegeler = new WeakSet<object>();
const istege = <T>(f: Oku<T>): Oku<T | undefined> => { const g: Oku<T | undefined> = (x, b, y) => x === undefined ? undefined : f(x, b, y); istegeler.add(g); return g; };
const dizi = <T>(f: Oku<T>, enCok: number): Oku<T[]> => (x, b, y) => {
  if (!Array.isArray(x) || x.length > enCok) return ret(y, 'liste geçersiz ya da çok uzun');
  return x.map((e, sira) => f(e, b, { ust: y, ad: { sira, boy: x.length } }));
};
const varliklar = <T extends Varlik>(f: Oku<T>, enCok: number): Oku<T[]> => (x, b, y) => {
  if (!Array.isArray(x) || x.length > enCok) return ret(y, 'liste geçersiz ya da çok uzun');
  const gorulen = new Set<string>();
  return x.map(e => {
    const id = nesneMi(e) ? kimlik(e['id'], b, y) : ret(y, 'nesne bekleniyordu');
    if (gorulen.has(id)) ret(y, 'aynı kimlik iki kez geçiyor');
    gorulen.add(id);
    return f(e, b, { ust: y, ad: { id } });
  });
};
type Alanlar<T> = { [K in keyof T]-?: Oku<T[K]> };
type NesneOku<T> = Oku<T> & { alanlar: Map<string, Oku<unknown>> };
function artikEkle(b: Baglam, y: Yol | null, ad: string, deger: unknown): void {
  const ham = JSON.stringify(deger);
  b.artikBayt += ham.length + ad.length;
  b.artiklar.push({ yol: [...adimlar(y), ad], ham });
}
function nesne<T extends object>(alanlar: Alanlar<T>): NesneOku<T> {
  const m = new Map(Object.entries(alanlar) as [string, Oku<unknown>][]);
  const f = (x: unknown, b: Baglam, y: Yol | null): T => {
    if (!nesneMi(x)) return ret(y, 'nesne bekleniyordu');
    const o = {};
    for (const [ad, oku] of m) {
      const d = oku(Object.hasOwn(x, ad) ? x[ad] : undefined, b, { ust: y, ad });
      if (d !== undefined) koy(o, ad, d);
    }
    for (const ad of Object.keys(x)) if (!m.has(ad)) artikEkle(b, y, ad, x[ad]);
    return o as T;
  };
  return Object.assign(f, { alanlar: m });
}
const kayitlar = <T>(kalip: RegExp, deger: Oku<T>, enCok: number): Oku<Record<string, T>> => (x, b, y) => {
  if (!nesneMi(x)) return ret(y, 'nesne bekleniyordu');
  const o: Record<string, T> = {};
  const adlar = Object.keys(x);
  if (adlar.length > enCok) ret(y, 'çok fazla alan');
  for (const ad of adlar) if (kalip.test(ad)) koy(o, ad, deger(x[ad], b, { ust: y, ad })); else artikEkle(b, y, ad, x[ad]);
  return o;
};
const json: Oku<Json> = x => x as Json;
const eklerKalip = kayitlar(/^[a-z0-9]+(\.[a-zA-Z0-9]+)+$/, json, 1000);
const ekler: Oku<Record<string, Json>> = (x, b, y) => { const e = eklerKalip(x, b, y); return JSON.stringify(e).length > 65536 ? ret(y, 'ek veri çok büyük') : e; };
const PARAM = /^[A-Za-z0-9][\w.-]{0,63}$/;
const varlik = { id: kimlik, ekler: istege(ekler) };

const kesir = nesne({ pay: tam(1, 1_000_000), payda: tam(1, 1_000_000) });
const ORANLAR = [44100, 48000, 88200, 96000, 176400, 192000] as const;
const kaynakOran = sayi(1000, 768000);
const icKonum = nesne<Extract<Konum, { tur: 'proje' }>>({ tur: secenek('proje'), yol: metin(240) });
const disKonum = nesne<Extract<Konum, { tur: 'dis' }>>({ tur: secenek('dis'), ad: metin(1024), ipucu: istege(metin(4096)) });
const konum: Oku<Konum> = (x, b, y) => {
  if (nesneMi(x) && x['tur'] === 'proje') {
    const k = icKonum(x, b, y);
    return medyaYoluGecerli(k.yol) ? k : ret(y, 'dosya yolu proje klasörünün dışına çıkıyor ya da geçersiz');
  }
  return disKonum(x, b, y);
};
const medya = nesne<Medya>({ ...varlik, ad: metin(1024), konum, boy: tam(0, Number.MAX_SAFE_INTEGER),
  sha256: nul((x, _b, y) => typeof x === 'string' && /^[0-9a-f]{64}$/.test(x) ? x : ret(y, 'özet geçersiz')),
  tur: secenek('kayit', 'iceAlinan', 'acilmis', 'islenmis', 'donmus', 'video', 'vekil', 'altyazi'),
  ses: istege(nesne<NonNullable<Medya['ses']>>({ oran: tam(1000, 768000), kanal: tam(1, 64), ornekSayisi: uzunluk, depo: secenek('s16', 's24', 's32', 'f32', 'f64') })),
  video: istege(nesne<NonNullable<Medya['video']>>({ en: tam(0, 65536), boy: tam(0, 65536), hiz: nul(kesir), kareSayisi: nul(uzunluk) })),
  kayit: istege(nesne<NonNullable<Medya['kayit']>>({ zaman: metin(64), olculenOran: nul(kaynakOran), bosluklar: dizi(nesne({ bas: uzunluk, boy: uzunluk }), 100_000), yarim: mantik })),
  uretim: istege(nesne<NonNullable<Medya['uretim']>>({ islem: metin(200), kaynaklar: dizi(kimlik, 1000), param: kayitlar(PARAM, json, 1000) })) });
const isaret = nesne<Isaret>({ ...varlik, konum: ornek, uzunluk, ad: metin(1024), not: metin(4096), renk,
  tur: secenek('isaret', 'altKlip', 'sahne', 'duzeltme', 'not', 'bosluk'), karakter: istege(kimlik), bitti: istege(mantik) });
const isaretler = varliklar(isaret, 100_000);
const belge = nesne<SesBelgesi>({ ...varlik, onceki: nul(kimlik), oran: tam(1000, 768000),
  kanallar: dizi(dizi(nesne({ medya: nul(kimlik), kaynakKanal: tam(0, 63), bas: uzunluk, boy: uzunluk }), 100_000), 64), isaretler });
const nokta: Oku<Nokta> = (x, b, y) => ++b.nokta > EN_COK_NOKTA ? ret(y, 'çok fazla otomasyon noktası') : noktaIc(x, b, y);
const noktaIc = nesne<Nokta>({ t: ornek, d: (x, _b, y) => x === '-inf' || (typeof x === 'number' && Number.isFinite(x)) ? x : ret(y, 'değer geçersiz'), ara: secenek('dogrusal', 'basamak', 'yumusak') });
const fade = nesne<Fade>({ uzunluk, egri: secenek('us', 'kosinus', 'esitGuc'), bukum: sayi(-1, 1), capraz: mantik });
const efekt = nesne<Efekt>({ ...varlik, tur: metin(200), surum: tam(0, 1e9), acik: mantik, karisim: sayi(0, 1), konum: secenek('faderOnce', 'faderSonra'),
  param: kayitlar<number | string | boolean>(PARAM, (x, b, y) => typeof x === 'number' ? sayi(-1e15, 1e15)(x, b, y) : typeof x === 'boolean' ? x : metin()(x, b, y), 10_000) });
const efektler = varliklar(efekt, 256);
const compKaynak = nesne<Extract<Klip['kaynak'], { tur: 'comp' }>>({ tur: secenek('comp'), replik: kimlik });
const belgeKaynak = nesne<Extract<Klip['kaynak'], { tur: 'belge' }>>({ tur: secenek('belge'), belge: kimlik });
const klip = nesne<Klip>({ ...varlik, iz: kimlik, ad: metin(1024), renk: nul(renk), grup: nul(kimlik), kat: tam(-1e9, 1e9),
  kaynak: (x, b, y) => (nesneMi(x) && x['tur'] === 'comp' ? compKaynak : belgeKaynak)(x, b, y),
  bas: ornek, uzunluk: tam(1, EN_COK_ORNEK), icerikBas: ornek, kazanc: db, pan, sustur: mantik, fazTers: mantik, kilit: secenek('yok', 'zaman', 'tam'),
  girisFade: nul(fade), cikisFade: nul(fade), hamKenar: mantik,
  zarflar: dizi(nesne<Klip['zarflar'][number]>({ hedef: secenek('kazanc', 'pan'), acik: mantik, noktalar: dizi(nokta, EN_COK_NOKTA) }), 2), isaretler, efektler });
const gonderim = nesne<Gonderim>({ ...varlik, hedef: kimlik, kazanc: db, pan, konum: secenek('faderOnce', 'faderSonra'), acik: mantik });
const seritAlan: Alanlar<Serit> = { ...varlik, ad: metin(1024), renk, kanal: secenek(1, 2, 6, 8), kazanc: db, pan, sustur: mantik, solo: mantik, soloKoru: mantik, fazTers: mantik,
  efektler, gonderimler: varliklar(gonderim, 256), otomasyonKipi: secenek('kapali', 'oku', 'yaz', 'dokun', 'tut') };
const iz = nesne<Iz>({ ...seritAlan, rol: secenek('diyalog', 'me', 'muzik', 'efekt', 'kilavuz', 'diger'), cikis: kimlik, karakter: nul(kimlik), girisKanallari: dizi(tam(0, 1023), 64),
  dondurma: istege(nesne<NonNullable<Iz['dondurma']>>({ medya: kimlik, durumOzeti: metin(200) })) });
const bus = nesne<Bus>({ ...seritAlan, cikis: kimlik });
const master = nesne<Master>({ ...seritAlan, etkinHedef: tam(0, 1000), hedefler: dizi(nesne<Master['hedefler'][number]>({ ad: metin(200), lufs: sayi(-100, 20), payLu: sayi(0, 100), tepeDbtp: sayi(-100, 20), diyalogKapili: mantik }), 1000) });
const otomasyon = nesne<Otomasyon>({ ...varlik, hedef: nesne({ varlik: kimlik, alan: metin(200) }), acik: mantik, korumali: mantik, noktalar: dizi(nokta, EN_COK_NOKTA) });
const karakter = nesne<Karakter>({ ...varlik, ad: metin(1024), renk, tarif: metin(4096), oyuncu: nul(nesne({ id: kimlik, takmaAd: metin(1024) })) });
const replik = nesne<Replik>({ ...varlik, no: tam(0, 1e9), karakter: kimlik, giris: ornek, cikis: ornek, surum: tam(0, 1e9), metin: metin(4096), ozgunMetin: metin(4096), not: metin(4096),
  kilitli: mantik, yenidenNedeni: istege(metin(4096)), tur: secenek('normal', 'tepki', 'nefes', 'kalabalik', 'sarki'), gorunurluk: secenek('ekranda', 'disinda', 'yari'),
  durum: secenek('bos', 'kaydedildi', 'secildi', 'onaylandi', 'mikste', 'bitti', 'yeniden', 'gereksiz'),
  comp: dizi(nesne<Replik['comp'][number]>({ alim: kimlik, bas: ornek, son: ornek, kayma: ornek, kazanc: db, gecis: uzunluk }), 10_000),
  dudak: dizi(nesne({ t: ornek, tip: metin(64) }), 100_000), altyazi: istege(nesne<NonNullable<Replik['altyazi']>>({ belge: kimlik, satir: metin(200), basMs: tam(0, 1e9), sonMs: tam(0, 1e9) })) });
const alim = nesne<Alim>({ ...varlik, replik: nul(kimlik), replikSurum: tam(0, 1e9), belge: kimlik, hamMedya: kimlik, dosyaBas: uzunluk, dosyaBoy: uzunluk, gecikme: ornek, ankraj: ornek,
  puan: secenek(0, 1, 2, 3, 4, 5), etiket: metin(1024), kisa: mantik, kirpma: mantik, tepe: db, gurultu: db, oyuncu: nul(kimlik), paket: nul(kimlik), copte: mantik, sonKlipler: istege(varliklar(klip, 100_000)) });
const video = nesne<Video>({ ...varlik, medya: kimlik, vekil: nul(kimlik), bas: ornek, uzunluk, ilkKare: tam(0, EN_COK_ORNEK), goster: mantik });
const altyazi = nesne<Altyazi>({ ...varlik, medya: kimlik, tur: secenek('srt', 'ass', 'vtt'), dil: metin(64) });
export const SINIR = { klip: 100_000, replik: 10_000, alim: 100_000, medya: 200_000, iz: 4096, karakter: 10_000 } as const;
const proje = nesne<Proje>({ ...varlik, ad: metin(1024), oran: secenek(...ORANLAR), panYasasi: secenek(0, -3, -4.5, -6), zamanCizgisi: nesne({ id: kimlik, surum: tam(0, 1e9) }),
  zamanKodu: nesne<Proje['zamanKodu']>({ hiz: kesir, dusurmeli: mantik, baslangicKare: tam(-1e9, 1e9) }),
  medya: varliklar(medya, SINIR.medya), belgeler: varliklar(belge, SINIR.medya), karakterler: varliklar(karakter, SINIR.karakter), replikler: varliklar(replik, SINIR.replik), alimlar: varliklar(alim, SINIR.alim),
  izler: varliklar(iz, SINIR.iz), buslar: varliklar(bus, SINIR.iz), master, klipler: varliklar(klip, SINIR.klip), otomasyon: varliklar(otomasyon, 100_000),
  isaretler, videolar: varliklar(video, 1000), altyazilar: varliklar(altyazi, 1000) });
const dosya = nesne<ResonaDosyasi>({ bicim: secenek('resona-proje'), surum: (x, _b, y) => Array.isArray(x) && x.length === 2 && x.every(n => Number.isSafeInteger(n) && n >= 0) ? [x[0], x[1]] : ret(y, 'sürüm geçersiz'),
  gerekenler: dizi(metin(200), 1000), nesil: tam(0, 1e9), oncekiOzet: nul(metin(64)), yazan: metin(200), yazildi: metin(64), proje });

export const OKUYUCU = { metin, tam, ornek, uzunluk, mantik, secenek, kimlik, renk, db, nul, dizi, varliklar, nesne, fade, oran: secenek(...ORANLAR), zamanCizgisi: proje.alanlar.get('zamanCizgisi') as Oku<Proje['zamanCizgisi']>, zamanKodu: proje.alanlar.get('zamanKodu') as Oku<Proje['zamanKodu']> };
export const semaOku = <T>(f: Oku<T>, x: unknown): T => f(x, { artiklar: [], artikBayt: 0, nokta: 0 }, null);

export function derinlik(b: Uint8Array): number {
  let d = 0, enCok = 0, dizge = false;
  for (let i = 0; i < b.length; i++) {
    const c = b[i]!;
    if (dizge) { if (c === 92) i++; else if (c === 34) dizge = false; }
    else if (c === 34) dizge = true;
    else if (c === 123 || c === 91) { if (++d > enCok) enCok = d; }
    else if (c === 125 || c === 93) d--;
  }
  return enCok;
}
export function guvenliJson(b: Uint8Array): unknown {
  if (b.length > EN_COK_DOSYA) throw new SemaHatasi('Dosya çok büyük.');
  if (derinlik(b) > EN_COK_DERINLIK) throw new SemaHatasi('Dosya çok derin iç içe geçmiş.');
  try { return JSON.parse(eskiAdlar(new TextDecoder('utf-8', { fatal: true }).decode(b))); } catch { throw new SemaHatasi('Dosya okunamadı: JSON bozuk.'); }
}
export interface OkunanProje { dosya: ResonaDosyasi; artiklar: Artik[]; salt: string | null; uyarilar: string[] }

export function projeOku(bayt: Uint8Array): OkunanProje {
  const x = guvenliJson(bayt), b: Baglam = { artiklar: [], artikBayt: 0, nokta: 0 }, uyarilar: string[] = [];
  const ana = nesneMi(x) && Array.isArray(x['surum']) ? x['surum'][0] : null;
  const yeni = typeof ana === 'number' && ana > SURUM[0];
  let d: ResonaDosyasi;
  try { d = dosya(x, b, null); } catch (h) { if (yeni) throw Object.assign(new SemaHatasi('Bu proje daha yeni bir Resona ile kaydedilmiş ve bu sürümde açılamıyor.'), { yeniSurum: true }); throw h; }
  let salt = yeni ? 'Bu proje daha yeni bir Resona ile kaydedilmiş. Bu sürümde yalnız bakabilirsin.' : null;
  if (d.gerekenler.length) salt ??= `Bu proje bu sürümde olmayan özellikler kullanıyor: ${d.gerekenler.slice(0, 5).join(', ').slice(0, 200)}. Yalnız bakabilirsin.`;
  if (b.artikBayt > EN_COK_ARTIK) { salt ??= 'Projede tanınmayan çok fazla veri var. Yalnız bakabilirsin.'; }
  return { dosya: { ...d, proje: basvuruOnar(d.proje, uyarilar) }, artiklar: b.artiklar, salt, uyarilar };
}

export function projeYaz(d: ResonaDosyasi, artiklar: readonly Artik[]): { bayt: Uint8Array; dusen: number } {
  if (!artiklar.length) return { bayt: new TextEncoder().encode(JSON.stringify(d)), dusen: 0 };
  const k = structuredClone(d) as unknown as Record<string, unknown>;
  const dizinler = new Map<unknown[], Map<string, object>>();
  let dusen = 0;
  for (const a of artiklar) {
    let o: unknown = k;
    for (const s of a.yol.slice(0, -1)) {
      if (typeof s === 'string') o = nesneMi(o) && Object.hasOwn(o, s) ? o[s] : undefined;
      else if (!Array.isArray(o)) o = undefined;
      else if ('id' in s) {
        let m = dizinler.get(o);
        if (!m) dizinler.set(o, m = new Map(o.map((v: Varlik) => [v.id, v])));
        o = m.get(s.id);
      } else o = o.length === s.boy ? o[s.sira] : undefined;
    }
    const ad = a.yol[a.yol.length - 1];
    if (nesneMi(o) && typeof ad === 'string' && !Object.hasOwn(o, ad)) koy(o, ad, JSON.parse(a.ham)); else dusen++;
  }
  return { bayt: new TextEncoder().encode(JSON.stringify(k)), dusen };
}

const DB_SIFIR: Omit<Serit, 'id' | 'ad' | 'renk'> = { kanal: 2, kazanc: 0, pan: 0, sustur: false, solo: false, soloKoru: false, fazTers: false, efektler: [], gonderimler: [], otomasyonKipi: 'kapali' };
export const bosSerit = (id: Kimlik, ad: string, r: string): Serit => ({ id, ad, renk: r, ...DB_SIFIR, efektler: [], gonderimler: [] });
export const bosIz = (id: Kimlik, ad: string, r: string, rol: Iz['rol'], cikis: Kimlik, k: Kimlik | null = null): Iz => ({ ...bosSerit(id, ad, r), rol, cikis, karakter: k, girisKanallari: [] });

export function basvuruOnar(p: Proje, uyarilar: string[]): Proje {
  const c: Proje = { ...p };
  const izKimlik = new Set(p.izler.map(i => i.id)), karakterler = new Set(p.karakterler.map(k => k.id)), belgeler = new Map(p.belgeler.map(b => [b.id, b])), buslar = new Map(p.buslar.map(b => [b.id, b]));
  const cikisGecerli = (id: Kimlik): boolean => { for (let n = 0, x: Kimlik | undefined = id; x !== undefined && n <= 32; n++) { if (x === p.master.id) return true; x = buslar.get(x)?.cikis; } return false; };
  let cikis = 0;
  const cikisOnar = <T extends { cikis: Kimlik }>(l: T[]): T[] => l.map(i => cikisGecerli(i.cikis) ? i : (cikis++, { ...i, cikis: p.master.id }));
  if (p.buslar.some(i => !cikisGecerli(i.cikis))) { c.buslar = cikisOnar(p.buslar); for (const b of c.buslar) buslar.set(b.id, b); }
  if (p.izler.some(i => !cikisGecerli(i.cikis))) c.izler = cikisOnar(p.izler);
  if (cikis) uyarilar.push(`${cikis} izin çıkışı bulunamadı; ana çıkışa bağlandı.`);
  if (c.izler.some(i => i.karakter !== null && !karakterler.has(i.karakter))) c.izler = c.izler.map(i => i.karakter !== null && !karakterler.has(i.karakter) ? { ...i, karakter: null } : i);

  const sahipsiz = p.klipler.filter(k => !izKimlik.has(k.iz)).length;
  if (sahipsiz) {
    const y = bosIz(crypto.randomUUID(), 'Kurtarılanlar', '#8A8F98', 'diger', p.master.id);
    c.izler = [...c.izler, y];
    c.klipler = p.klipler.map(k => izKimlik.has(k.iz) ? k : { ...k, iz: y.id });
    uyarilar.push(`${sahipsiz} klibin izi bulunamadı; “Kurtarılanlar” izine kondu.`);
  }
  const eksik = p.klipler.filter(k => k.kaynak.tur === 'belge' && !belgeler.has(k.kaynak.belge)).length;
  if (eksik) uyarilar.push(`${eksik} klibin sesi projede bulunamadı; sessiz çalınacak.`);
  const adsiz = p.replikler.filter(r => !karakterler.has(r.karakter)).length;
  if (adsiz) {
    const y: Karakter = { id: crypto.randomUUID(), ad: 'Bilinmeyen', renk: '#8A8F98', tarif: '', oyuncu: null };
    c.karakterler = [...p.karakterler, y];
    c.replikler = p.replikler.map(r => karakterler.has(r.karakter) ? r : { ...r, karakter: y.id });
    uyarilar.push(`${adsiz} repliğin karakteri bulunamadı; “Bilinmeyen” yapıldı.`);
  }
  const bitti = new Set<Kimlik>(), kes = new Set<Kimlik>();
  for (const b of p.belgeler) {
    const yolda = new Set<Kimlik>();
    for (let x: SesBelgesi | undefined = b; x && !bitti.has(x.id); x = x.onceki === null ? undefined : belgeler.get(x.onceki)) {
      yolda.add(x.id);
      if (x.onceki !== null && (yolda.has(x.onceki) || !belgeler.has(x.onceki))) { kes.add(x.id); break; }
    }
    for (const id of yolda) bitti.add(id);
  }
  if (kes.size) { c.belgeler = p.belgeler.map(b => kes.has(b.id) ? { ...b, onceki: null } : b); uyarilar.push(`${kes.size} ses belgesinin geçmişi bozuktu; bağı kesildi.`); }
  return c;
}

export const TABLOLAR = { medya, belgeler: belge, karakterler: karakter, replikler: replik, alimlar: alim, izler: iz, klipler: klip, isaretler: isaret, videolar: video, altyazilar: altyazi } as const;
export type Tablo = keyof typeof TABLOLAR;
const PROJE_ALANLARI = new Set(['ad', 'panYasasi', 'zamanCizgisi', 'zamanKodu', 'ekler']);

function alanOku(tablo: Degisiklik['tablo'], alan: string): Oku<unknown> {
  const m = tablo === 'proje' ? proje.alanlar : tablo === 'master' ? master.alanlar : TABLOLAR[tablo].alanlar;
  const f = alan === 'id' || (tablo === 'proje' && !PROJE_ALANLARI.has(alan)) ? undefined : m.get(alan);
  return f ?? ret(null, `bu alan değiştirilemez: ${tablo}.${alan.slice(0, 64)}`);
}
export const istegeBagli = (tablo: Degisiklik['tablo'], alan: string): boolean => istegeler.has(alanOku(tablo, alan));

const TABLO_ADLARI: readonly unknown[] = ['proje', 'master', ...Object.keys(TABLOLAR)];
function degisiklikOku(x: unknown): Degisiklik {
  if (!nesneMi(x) || !TABLO_ADLARI.includes(x['tablo'])) return ret(null, 'işlem geçersiz');
  const tablo = x['tablo'] as Degisiklik['tablo'], b: Baglam = { artiklar: [], artikBayt: 0, nokta: 0 }, id = kimlik(x['id'], b, null), y: Yol = { ust: null, ad: tablo };
  const { alan: a, deger: d, sira } = x;
  if (a !== undefined) {
    if (typeof a !== 'string') return ret(y, 'alan adı geçersiz');
    const f = alanOku(tablo, a);
    return { tablo, id, alan: a, deger: d === null && istegeler.has(f) ? null : d === undefined ? ret(y, 'değer eksik') : f(d, b, { ust: y, ad: a }) };
  }
  if (tablo === 'proje' || tablo === 'master') return ret(y, 'bütünüyle değiştirilemez');
  if (d === null) return { tablo, id, deger: null };
  const v = TABLOLAR[tablo](d, b, y);
  if (v.id !== id) ret(y, 'kimlikler uyuşmuyor');
  return sira === undefined ? { tablo, id, deger: v } : { tablo, id, deger: v, sira: tam(0, 1e6)(sira, b, y) };
}
const EN_COK_DEGISIKLIK = 500_000;
const liste = (x: unknown): Degisiklik[] => Array.isArray(x) && x.length <= EN_COK_DEGISIKLIK ? x.map(degisiklikOku) : ret(null, 'işlem listesi geçersiz');
export function islemOku(x: unknown): Islem {
  if (!nesneMi(x)) return ret(null, 'işlem geçersiz');
  const i: Islem = { ad: metin(300)(x['ad'], { artiklar: [], artikBayt: 0, nokta: 0 }, null), geri: liste(x['geri']), ileri: liste(x['ileri']) };
  if (x['kalici'] !== undefined) i.kalici = liste(x['kalici']);
  return i;
}
