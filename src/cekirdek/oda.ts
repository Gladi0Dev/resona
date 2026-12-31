import { createCipheriv, createDecipheriv, createHash, hkdfSync, randomBytes } from 'node:crypto';
import { ODA_SINIR, type DosyaBaslatYaniti, type DosyaBitirYaniti, type DosyaKimligi, type DosyaUstverisi, type Kutu, type OdaBaglantisi, type OdaDosyaTuru, type OdaDurumu, type OdaGorunumu, type OdaHataKodu, type OdaHatasi, type OdaKimligi, type OdaKisisi, type OdaNedeni, type OdaReplikHali, type OdaSorunu, type SunucuDosyasi, type SunucuIletisi, type SunucuUyesi, type UyeDurumu, type UyeKimligi, type UyeKunyesi } from '../ortak/oda.ts';
import type { DonusManifesti, GidisManifesti, Hamli, PaketManifesti } from '../ortak/paket.ts';
import type { Kimlik, Klip, Proje } from '../ortak/proje.ts';
import type { Islem } from '../ortak/sozlesme.ts';
import { ayriKlip, katla, kayitliMi } from './islemler.ts';
import { dahaYenisiAcilmis, duzMedya, gidisIslemi, paketBagi, replikBagi } from './paket.ts';
import { derinlik, OKUYUCU as O, SemaHatasi, semaOku, SINIR, type Oku } from './sema.ts';

const T = 'resona-oda-1', ETIKET = ODA_SINIR.etiket, NONCE = 12, SIFIR = Buffer.alloc(16), EN_COK_ZAMAN = 8.64e15, EN_COK_ORNEK = 1e10, EN_COK_DERINLIK = 32, EN_COK_BASLIK = 100;
export const YANIT_SINIRI = 32 * 2 ** 20;
export const ODA_KIMLIGI = /^[0-9a-f]{32}$/;
const ANAHTAR = /^[0-9a-f]{64}$/;
const ozetle = (b: Uint8Array | string): Buffer => createHash('sha256').update(b).digest();
export const ozetHex = (b: Uint8Array | string): string => ozetle(b).toString('hex');
export const yeniOdaKimligi = (): string => randomBytes(16).toString('hex');
const hex16 = (s: string): Buffer => { if (!ODA_KIMLIGI.test(s)) throw new RangeError('oda kimliği geçersiz'); return Buffer.from(s, 'hex'); };
const u32 = (n: number): Buffer => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const u64 = (n: number): Buffer => { const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(n)); return b; };
const turet = (ikm: Uint8Array, salt: Uint8Array | string, info: string, boy: number): Buffer => Buffer.from(hkdfSync('sha256', ikm, salt, info, boy));

export interface OdaAnahtarlari { oda: OdaKimligi; ileti: Buffer; dosya: Buffer }
export function anahtarlariTuret(odaSirri: Uint8Array): OdaAnahtarlari {
  if (odaSirri.length !== 16) throw new RangeError('oda sırrı 16 bayt olmalı');
  return { oda: turet(odaSirri, T, 'kimlik', 16).toString('hex'), ileti: turet(odaSirri, T, 'ileti', 32), dosya: turet(odaSirri, T, 'dosya', 32) };
}
export const parcaAnahtari = (a: OdaAnahtarlari, dosya: DosyaKimligi): Buffer => turet(a.dosya, hex16(dosya), `${T}/parca`, 32);

function sifrele(anahtar: Buffer, nonce: Buffer, ek: Buffer, duz: Uint8Array): Buffer {
  const c = createCipheriv('aes-256-gcm', anahtar, nonce, { authTagLength: ETIKET }).setAAD(ek);
  return Buffer.concat([c.update(duz), c.final(), c.getAuthTag()]);
}
function sifreAc(anahtar: Buffer, nonce: Uint8Array, ek: Buffer, veri: Uint8Array): Buffer | null {
  if (veri.length < ETIKET) return null;
  const son = veri.length - ETIKET, c = createDecipheriv('aes-256-gcm', anahtar, nonce, { authTagLength: ETIKET }).setAAD(ek).setAuthTag(veri.subarray(son));
  const duz = c.update(veri.subarray(0, son));
  try { return Buffer.concat([duz, c.final()]); } catch { return null; }
}

const KUTU_TURU = { kunye: 1, durum: 2, ustveri: 3 } as const;
type KutuTuru = keyof typeof KUTU_TURU;
const BASE64 = /^[A-Za-z0-9+/]+={0,2}$/;
const kutuMu = (x: unknown, enCok: number): x is Kutu => typeof x === 'string' && x.length <= enCok && x.length % 4 === 0 && BASE64.test(x);
const kutuEki = (a: OdaAnahtarlari, tur: KutuTuru, uye: UyeKimligi, dosya: DosyaKimligi | null): Buffer => Buffer.concat([Buffer.from(`${T}/kutu\0`), Buffer.of(KUTU_TURU[tur]), hex16(a.oda), hex16(uye), dosya === null ? SIFIR : hex16(dosya)]);
function kutula(a: OdaAnahtarlari, tur: KutuTuru, uye: UyeKimligi, dosya: DosyaKimligi | null, icerik: unknown, nonce: Buffer): Kutu {
  const k = Buffer.concat([nonce, sifrele(a.ileti, nonce, kutuEki(a, tur, uye, dosya), Buffer.from(JSON.stringify(icerik)))]).toString('base64');
  if (k.length > ODA_SINIR[tur]) throw new RangeError(`${tur} kutuya sığmıyor`);
  return k;
}
function kutuAc<Tip>(a: OdaAnahtarlari, tur: KutuTuru, uye: UyeKimligi, dosya: DosyaKimligi | null, kutu: Kutu, oku: Oku<Tip>): Tip | null {
  if (!kutuMu(kutu, ODA_SINIR[tur])) return null;
  const b = Buffer.from(kutu, 'base64'), duz = b.length > NONCE ? sifreAc(a.ileti, b.subarray(0, NONCE), kutuEki(a, tur, uye, dosya), b.subarray(NONCE)) : null;
  try { return duz && semaOku(oku, jsonOku(duz)); } catch (h) { if (h instanceof SemaHatasi) return null; throw h; }
}
function jsonOku(b: Uint8Array): unknown { if (derinlik(b) > EN_COK_DERINLIK) throw new SemaHatasi('JSON çok derin'); try { return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(b)); } catch { throw new SemaHatasi('JSON bozuk'); } }

const kural = (iyi: boolean, neden: string): void => { if (!iyi) throw new SemaHatasi(neden); };
const kalip = (k: RegExp, ne: string): Oku<string> => (x, _b, _y) => typeof x === 'string' && k.test(x) ? x : (() => { throw new SemaHatasi(`${ne} geçersiz`); })();
const kutuOku = (enCok: number): Oku<Kutu> => (x, _b, _y) => kutuMu(x, enCok) ? x : (() => { throw new SemaHatasi('kutu geçersiz'); })();
const hex32 = kalip(ODA_KIMLIGI, 'kimlik'), hex64 = kalip(ANAHTAR, 'özet'), sayac = O.tam(0, Number.MAX_SAFE_INTEGER), zaman = O.tam(0, EN_COK_ZAMAN), tur = O.secenek('gidis', 'video', 'donus');
const TUR_BOYU: Record<OdaDosyaTuru, number> = { gidis: ODA_SINIR.gidisBayt, video: ODA_SINIR.videoBayt, donus: ODA_SINIR.donusBayt };
const denetli = <Tip>(f: Oku<Tip>, denet: (x: Tip) => void): Oku<Tip> => (x, b, y) => { const d = f(x, b, y); denet(d); return d; };
const tekil = <Tip>(l: readonly Tip[], ne: string): void => kural(new Set(l).size === l.length, `${ne} yineleniyor`);

const GORUNMEZ = /[\p{Cc}\u00ad\u061c\u180e\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/gu;
const adTemizle = (ad: string, enCok: number): string => {
  const s = [...ad.toWellFormed().replace(/\s+/g, ' ').replace(GORUNMEZ, '').normalize('NFC').replace(/ +/g, ' ').trim()].slice(0, enCok).join('').trim();
  return /[\p{L}\p{N}\p{P}\p{S}]/u.test(s) ? s : '';
};
export const odaAdi = (ad: string): string => adTemizle(ad, ODA_SINIR.ad) || 'Oyuncu';
export function adlariDagit(uyeler: readonly { uye: UyeKimligi; ad: string; sira: number }[]): Map<UyeKimligi, string> {
  const c = new Map<UyeKimligi, string>(), alinan = new Set<string>();
  for (const u of [...uyeler].sort((a, b) => a.sira - b.sira || (a.uye < b.uye ? -1 : 1))) {
    const taban = odaAdi(u.ad);
    let ad = taban;
    for (let i = 2; alinan.has(katla(ad)); i++) ad = `${taban} (${i})`;
    alinan.add(katla(ad)); c.set(u.uye, ad);
  }
  return c;
}

const kunye = O.nesne<UyeKunyesi>({ ad: O.metin(1024) });
const durum = denetli(O.nesne<UyeDurumu>({ karakterler: O.dizi(O.kimlik, ODA_SINIR.karakter), kayitta: O.mantik, tamam: O.tam(0, SINIR.replik), toplam: O.tam(0, SINIR.replik), yolda: O.tam(0, SINIR.alim), yoldakiler: O.dizi(O.kimlik, ODA_SINIR.yoldaki) }),
  d => { kural(d.tamam <= d.toplam, 'durum tutarsız'); tekil(d.karakterler, 'karakter'); tekil(d.yoldakiler, 'replik'); });
const USTVERI: { [K in OdaDosyaTuru]: Oku<Extract<DosyaUstverisi, { tur: K }>> } = {
  gidis: O.nesne({ sha256: hex64, tur: O.secenek('gidis') }),
  donus: O.nesne({ sha256: hex64, tur: O.secenek('donus'), replik: O.kimlik }),
  video: O.nesne({ sha256: hex64, tur: O.secenek('video'), ad: O.metin(1024), uzanti: O.secenek('mp4', 'mov'), bas: O.tam(-EN_COK_ORNEK, EN_COK_ORNEK), ilkKare: O.tam(0, EN_COK_ORNEK) }),
};
export const kunyeKutula = (a: OdaAnahtarlari, uye: UyeKimligi, ad: string, nonce: Buffer = randomBytes(NONCE)): Kutu => kutula(a, 'kunye', uye, null, { ad: odaAdi(ad) } satisfies UyeKunyesi, nonce);
export const kunyeAc = (a: OdaAnahtarlari, uye: UyeKimligi, k: Kutu): UyeKunyesi | null => { const x = kutuAc(a, 'kunye', uye, null, k, kunye); return x && { ad: odaAdi(x.ad) }; };
export const durumKutula = (a: OdaAnahtarlari, uye: UyeKimligi, d: UyeDurumu): Kutu => kutula(a, 'durum', uye, null, d, randomBytes(NONCE));
export const durumAc = (a: OdaAnahtarlari, uye: UyeKimligi, k: Kutu): UyeDurumu | null => kutuAc(a, 'durum', uye, null, k, durum);
export const ustveriKutula = (a: OdaAnahtarlari, uye: UyeKimligi, dosya: DosyaKimligi, u: DosyaUstverisi): Kutu => kutula(a, 'ustveri', uye, dosya, u.tur === 'video' ? { ...u, ad: adTemizle(u.ad, 200) || 'Video' } : u, randomBytes(NONCE));
export const ustveriAc = <K extends OdaDosyaTuru>(a: OdaAnahtarlari, d: { gonderen: UyeKimligi; dosya: DosyaKimligi; tur: K; ustveri: Kutu }): Extract<DosyaUstverisi, { tur: K }> | null => kutuAc(a, 'ustveri', d.gonderen, d.dosya, d.ustveri, USTVERI[d.tur]);

export interface DosyaTanimi { dosya: DosyaKimligi; gonderen: UyeKimligi; tur: OdaDosyaTuru; boy: number }
const DOSYA_TURU: Record<OdaDosyaTuru, number> = { gidis: 1, video: 2, donus: 3 };
export const parcaSayisi = (boy: number): number => Math.ceil(boy / ODA_SINIR.parcaDuz);
export function parcaAraligi(boy: number, no: number): { bas: number; boy: number } {
  if (!Number.isSafeInteger(boy) || boy < 1 || !Number.isInteger(no) || no < 1 || no > parcaSayisi(boy)) throw new RangeError('parça numarası geçersiz');
  const bas = (no - 1) * ODA_SINIR.parcaDuz;
  return { bas, boy: Math.min(ODA_SINIR.parcaDuz, boy - bas) };
}
const parcaEki = (a: OdaAnahtarlari, d: DosyaTanimi, no: number): Buffer => Buffer.concat([Buffer.from(`${T}/dosya\0`), hex16(a.oda), hex16(d.gonderen), hex16(d.dosya), Buffer.of(DOSYA_TURU[d.tur]), u32(no), u32(parcaSayisi(d.boy)), u64(d.boy)]);
const parcaNoncesi = (no: number): Buffer => Buffer.concat([Buffer.alloc(8), u32(no)]);
export function parcaSifrele(a: OdaAnahtarlari, d: DosyaTanimi, no: number, duz: Uint8Array, beklenen: string): Buffer | null {
  if (duz.length !== parcaAraligi(d.boy, no).boy || ozetHex(duz) !== beklenen) return null;
  return sifrele(parcaAnahtari(a, d.dosya), parcaNoncesi(no), parcaEki(a, d, no), duz);
}
export function parcaAc(a: OdaAnahtarlari, d: DosyaTanimi, no: number, veri: Uint8Array): Buffer | null {
  return veri.length === parcaAraligi(d.boy, no).boy + ETIKET ? sifreAc(parcaAnahtari(a, d.dosya), parcaNoncesi(no), parcaEki(a, d, no), veri) : null;
}

export class OdaMetniHatasi extends Error { override name = 'OdaMetniHatasi'; readonly kod: 'davetYok' | 'davetBozuk' | 'kodBozuk'; constructor(kod: OdaMetniHatasi['kod']) { super(kod); this.kod = kod; } }
const HARFLER = '0123456789ABCDEFGHJKMNPQRSTVWXYZ', HARF = new Map([...HARFLER].map((h, i) => [h, i])).set('I', 1).set('L', 1).set('O', 0);
const ATLANAN = /[\s\p{Cf}\p{Pd}]/u;
function harfle(b: Uint8Array): string {
  let s = '', t = 0, n = 0;
  for (const x of b) { t = (t << 8) | x; n += 8; while (n >= 5) { n -= 5; s += HARFLER[(t >> n) & 31]; } t &= (1 << n) - 1; }
  return n ? s + HARFLER[(t << (5 - n)) & 31] : s;
}
function harfOku(s: string, enCok: number): number[] {
  const l: number[] = [];
  for (const h of s) {
    if (l.length >= enCok) break;
    if (ATLANAN.test(h)) continue;
    const d = HARF.get(h.toUpperCase());
    if (d === undefined) break;
    l.push(d);
  }
  return l;
}
function harfCoz(l: readonly number[], boy: number): Buffer | null {
  const b = Buffer.alloc(boy), gereken = Math.ceil(boy * 8 / 5);
  if (l.length < gereken) return null;
  let t = 0, n = 0, i = 0;
  for (const d of l.slice(0, gereken)) { t = (t << 5) | d; n += 5; if (n >= 8) { n -= 8; b[i++] = t >> n; t &= (1 << n) - 1; } }
  return b;
}
const YEREL = /^(?:localhost|127\.0\.0\.1):([1-9]\d{0,4})$/, ALAN = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z](?:[a-z0-9-]{0,61}[a-z0-9])$/;
export function sunucuGecerli(ad: string, yerel = false): boolean {
  const y = YEREL.exec(ad);
  return y ? yerel && Number(y[1]) <= 65_535 : ad.length <= 100 && ALAN.test(ad);
}
export const sunucuAdresi = (sunucu: string): { http: string; ws: string } => YEREL.test(sunucu) ? { http: `http://${sunucu}`, ws: `ws://${sunucu}` } : { http: `https://${sunucu}`, ws: `wss://${sunucu}` };
function kodYaz(baslik: string, sabit: Uint8Array, sunucu: string): string {
  if (!sunucuGecerli(sunucu, true)) throw new RangeError('sunucu adı geçersiz');
  const b = Buffer.concat([Buffer.of(1), sabit, Buffer.of(sunucu.length), Buffer.from(sunucu, 'ascii')]);
  return `${baslik} ${harfle(Buffer.concat([b, ozetle(b).subarray(0, 4)]))}`;
}
const baslikKalibi = (b: string): RegExp => new RegExp([...b].join('[\\s\\p{Cf}\\p{Pd}]*'), 'giu');
function kodOku(metin: string, baslik: RegExp, sabitBoy: number, yerel: boolean): { bulundu: boolean; kod: { sabit: Buffer; sunucu: string } | null } {
  const basliklar = [...metin.matchAll(baslik)], bulundu = basliklar.length > 0;
  for (const e of basliklar.slice(-EN_COK_BASLIK).reverse()) {
    const bas = sabitBoy + 2, l = harfOku(metin.slice(e.index + e[0].length, e.index + e[0].length + ODA_SINIR.davet), Math.ceil((bas + 104) * 8 / 5)), n = harfCoz(l, bas)?.[bas - 1], b = n === undefined ? null : harfCoz(l, bas + n + 4);
    if (!b || b[0] !== 1 || !ozetle(b.subarray(0, -4)).subarray(0, 4).equals(b.subarray(-4)) || HARF.get(harfle(b).at(-1)!) !== l[Math.ceil(b.length * 8 / 5) - 1]) continue;
    const sunucu = b.toString('latin1', bas, bas + n!);
    if (sunucuGecerli(sunucu, yerel)) return { bulundu, kod: { sabit: Buffer.from(b.subarray(1, bas - 1)), sunucu } };
  }
  return { bulundu, kod: null };
}
export interface Davet { odaSirri: Buffer; katilma: Buffer; sunucu: string }
export interface SunucuKodu { kurma: Buffer; sunucu: string }
const DAVET = baslikKalibi('RESONA1'), SUNUCU_KODU = baslikKalibi('RESONAS1');
export function davetYaz(d: Davet): string {
  if (d.odaSirri.length !== 16 || d.katilma.length !== 16) throw new RangeError('davet sırrı geçersiz');
  return kodYaz('RESONA1', Buffer.concat([d.odaSirri, d.katilma]), d.sunucu);
}
export function davetOku(metin: string, yerel = false): Davet {
  const { bulundu, kod } = kodOku(metin, DAVET, 32, yerel);
  if (!kod) throw new OdaMetniHatasi(bulundu ? 'davetBozuk' : 'davetYok');
  return { odaSirri: kod.sabit.subarray(0, 16), katilma: kod.sabit.subarray(16), sunucu: kod.sunucu };
}
export function sunucuKoduYaz(k: SunucuKodu): string {
  if (k.kurma.length !== 32) throw new RangeError('kurma anahtarı geçersiz');
  return kodYaz('RESONAS1', k.kurma, k.sunucu);
}
export function sunucuKoduOku(metin: string, yerel = false): SunucuKodu {
  const { kod } = kodOku(metin.slice(0, ODA_SINIR.sunucuKodu), SUNUCU_KODU, 32, yerel);
  if (!kod) throw new OdaMetniHatasi('kodBozuk');
  return { kurma: kod.sabit, sunucu: kod.sunucu };
}
export const davetMetni = (proje: string, d: Davet): string => `“${adTemizle(proje, 200) || 'Proje'}” dublajına davetlisin.\n1. Resona’yı aç, “Odaya katıl”a bas.\n2. Bu iletinin tamamını yapıştır.\n${davetYaz(d)}`;

const uye = O.nesne<SunucuUyesi>({ uye: hex32, rol: O.secenek('yonetmen', 'oyuncu'), sira: sayac, kunye: kutuOku(ODA_SINIR.kunye), durum: O.nul(kutuOku(ODA_SINIR.durum)), bagli: O.mantik, sonGorulme: zaman });
const dosya = denetli(O.nesne<SunucuDosyasi>({ dosya: hex32, gonderen: hex32, tur, boy: O.tam(1, ODA_SINIR.videoBayt), ustveri: kutuOku(ODA_SINIR.ustveri), sira: sayac, degisim: sayac, hal: O.secenek('duruyor', 'alindi', 'bozuk', 'silindi') }), d => kural(d.boy <= TUR_BOYU[d.tur], 'dosya çok büyük'));
const gorunum = denetli(O.nesne<OdaGorunumu>({ saat: zaman, bitis: zaman, davetBitis: O.nul(zaman), degisim: sayac, bayt: sayac, uyeler: O.dizi(uye, ODA_SINIR.uye), dosyalar: O.dizi(dosya, ODA_SINIR.dosyaSatiri) }), g => {
  tekil(g.uyeler.map(u => u.uye), 'üye'); tekil(g.dosyalar.map(d => d.dosya), 'dosya');
  kural(g.uyeler.filter(u => u.rol === 'yonetmen').length === 1, 'yönetmen tutarsız');
});
export const YANIT = {
  gorunum, bos: ((x, _b, _y) => { kural(typeof x === 'object' && x !== null, 'yanıt nesne değil'); return null; }) as Oku<null>,
  davet: O.nesne<{ davetBitis: number }>({ davetBitis: zaman }), bitir: O.nesne<DosyaBitirYaniti>({ sira: sayac }),
  baslat: (boy: number): Oku<DosyaBaslatYaniti> => denetli(O.nesne<DosyaBaslatYaniti>({ bitti: O.mantik, sira: O.nul(sayac), var: O.dizi(O.tam(1, parcaSayisi(boy)), parcaSayisi(boy)) }), y => { kural(y.bitti === (y.sira !== null), 'başlatma yanıtı tutarsız'); tekil(y.var, 'parça'); }),
};
const HATA_DURUMU: Record<OdaHataKodu, number> = { gecersiz: 400, yetki: 401, rol: 403, atildin: 403, katilimKapali: 403, yok: 404, farkli: 409, bastan: 409, dolu: 409, silindi: 410, buyuk: 413, surum: 426, yavas: 429, ic: 500, kota: 507 };
const hata = O.nesne<{ kod: OdaHataKodu }>({ kod: O.secenek(...Object.keys(HATA_DURUMU) as OdaHataKodu[]) });
export function hataOku(durumKodu: number, protokol: string | null, govde: Uint8Array): OdaHatasi | null {
  if (!protokol || govde.length > ODA_SINIR.json) return null;
  try {
    const x = jsonOku(govde), { kod } = semaOku(hata, x), sn = (x as { bekleSn?: unknown }).bekleSn;
    return HATA_DURUMU[kod] !== durumKodu ? null : { kod, tekrar: kod === 'yavas' || kod === 'ic', ...(typeof sn === 'number' && sn > 0 && sn <= 3600 ? { bekleSn: sn } : {}) };
  } catch (h) { if (h instanceof SemaHatasi) return null; throw h; }
}
export type OdaYaniti<Tip> = { tamam: true; deger: Tip } | { tamam: false; hata: OdaHatasi | null };
export function yanitCoz<Tip>(durumKodu: number, protokol: string | null, govde: Uint8Array, oku: Oku<Tip>): OdaYaniti<Tip> {
  if (durumKodu !== 200) return { tamam: false, hata: hataOku(durumKodu, protokol, govde) };
  try { return protokol && govde.length <= YANIT_SINIRI ? { tamam: true, deger: semaOku(oku, jsonOku(govde)) } : { tamam: false, hata: null }; } catch (h) { if (h instanceof SemaHatasi) return { tamam: false, hata: null }; throw h; }
}
const ILETI: { [K in SunucuIletisi['t']]: Oku<Extract<SunucuIletisi, { t: K }>> } = {
  uye: O.nesne({ t: O.secenek('uye'), uye }), uyeGitti: O.nesne({ t: O.secenek('uyeGitti'), uye: hex32 }), dosya: O.nesne({ t: O.secenek('dosya'), dosya }),
};
export function iletiOku(metin: string): SunucuIletisi | null {
  if (metin.length > ODA_SINIR.ws) throw new SemaHatasi('ileti çok uzun');
  const x = jsonOku(Buffer.from(metin)), t = typeof x === 'object' && x !== null ? (x as { t?: unknown }).t : undefined;
  if (typeof t !== 'string') throw new SemaHatasi('ileti türsüz');
  return Object.hasOwn(ILETI, t) ? semaOku<SunucuIletisi>(ILETI[t as SunucuIletisi['t']], x) : null;
}

export interface BitenTekrar { replik: Kimlik; alim: Kimlik }
function duyulanTekrarlar(p: Proje): BitenTekrar[] {
  const replikler = new Map(p.replikler.map(r => [r.id, r])), duyulan = new Set(p.klipler.flatMap((k: Klip) => k.kaynak.tur === 'belge' && !k.sustur && !ayriKlip(k) ? [k.kaynak.belge] : []));
  return p.alimlar.flatMap(a => {
    const r = a.copte || a.replik === null || !duyulan.has(a.belge) ? undefined : replikler.get(a.replik);
    return r && r.metin.trim() && replikBagi(r) ? [{ replik: r.id, alim: a.id }] : [];
  });
}
export function yeniBitenler(p: Proje, gonderilen: ReadonlySet<Kimlik>): BitenTekrar[] {
  const l = duyulanTekrarlar(p).filter(x => !gonderilen.has(x.alim));
  if (!l.length) return l;
  const alimlar = new Map(p.alimlar.map(a => [a.id, a])), belgeler = new Map(p.belgeler.map(b => [b.id, b])), medya = new Map(p.medya.map(m => [m.id, m]));
  return l.filter(x => { const a = alimlar.get(x.alim)!; return duzMedya(belgeler.get(a.belge), medya.get(a.hamMedya)) !== null; });
}

export function gidisUyarla<M extends Hamli<GidisManifesti>>(m: M, karakterler: readonly Kimlik[]): M | null {
  const secili = new Set(karakterler), secilen = m.karakterler.map(k => k.id).filter(k => secili.has(k));
  return secilen.length ? { ...m, secilen, replikler: m.replikler.map(r => r.yeniden && !secili.has(r.karakter) ? { ...r, yeniden: null } : r) } : null;
}
export function sonGidisIslemi(p: Proje, son: Hamli<GidisManifesti>, karakterler: readonly Kimlik[]): Islem | null {
  const m = gidisUyarla(son, karakterler);
  return m && paketBagi(p)?.proje === m.proje.id && !dahaYenisiAcilmis(p, m) ? gidisIslemi(p, m).islem : null;
}
const siraliJson = (x: unknown): string => JSON.stringify(x, (_a, d: unknown) => typeof d === 'object' && d !== null && !Array.isArray(d) ? Object.fromEntries(Object.entries(d).sort(([a], [b]) => a < b ? -1 : 1)) : d);
export interface GidisIzi { ozet: string; replikler: Record<Kimlik, [icerik: string, istek: Kimlik | null]> }
export function gidisIzi(m: Hamli<GidisManifesti>): GidisIzi {
  const { id: _i, yazildi: _y, kisi: _k, video: _v, ham: _h, ...icerik } = m;
  return { ozet: ozetHex(siraliJson(icerik)), replikler: Object.fromEntries(m.replikler.map(r => [r.id, [ozetHex(JSON.stringify([r.metin, r.giris, r.cikis, r.karakter, r.gerekmez])).slice(0, 16), r.yeniden?.istek ?? null]])) };
}
export function degisenReplikler(eski: GidisIzi, yeni: GidisIzi): number {
  let n = Object.keys(eski.replikler).filter(id => !Object.hasOwn(yeni.replikler, id)).length;
  for (const [id, [icerik, istek]] of Object.entries(yeni.replikler)) { const e = Object.hasOwn(eski.replikler, id) ? eski.replikler[id] : undefined; if (!e || e[0] !== icerik || (istek !== null && istek !== e[1])) n++; }
  return n;
}
export const sonrakiZaman = (son: string | null, simdi: number): string => new Date(Math.max(simdi, son === null ? 0 : Date.parse(son) + 1)).toISOString();

export type GonderenBaglari = Readonly<Record<Kimlik, UyeKimligi>>;
export interface DonusBeklentisi { proje: Kimlik; replik: Kimlik; uye: UyeKimligi; ad: string; baglar: GonderenBaglari; uyeler: ReadonlySet<UyeKimligi> }
const uyeninGondereni = (uye: UyeKimligi, gonderen: Kimlik): Kimlik => ozetHex(`${uye}|${gonderen}`).replace(/^(.{8})(.{4}).(.{3}).(.{3})(.{12}).*$/, '$1-$2-4$3-8$4-$5');
export function donusDenetle(m: PaketManifesti, b: DonusBeklentisi): { manifest: Hamli<DonusManifesti>; baglar: GonderenBaglari } | null {
  if (m.tur !== 'donus' || m.alimlar.length !== 1 || m.proje.id !== b.proje || m.alimlar[0]!.replik !== b.replik) return null;
  const sahibi = (g: Kimlik): UyeKimligi | null => Object.hasOwn(b.baglar, g) ? b.baglar[g]! : null;
  let gonderen = m.gonderen;
  for (let s = sahibi(gonderen); s !== null && s !== b.uye; s = sahibi(gonderen)) {
    const y = uyeninGondereni(b.uye, gonderen);
    if (!b.uyeler.has(s) && sahibi(y) !== b.uye) break;
    gonderen = y;
  }
  return { manifest: { ...m, gonderen, kisi: b.ad }, baglar: sahibi(gonderen) === b.uye ? b.baglar : { ...b.baglar, [gonderen]: b.uye } };
}

export type GidenHali = 'hazir' | 'yukleniyor' | 'yuklendi' | 'alindi' | 'gonderilemedi';
export type Gidenler = ReadonlyMap<Kimlik, { replik: Kimlik; hal: GidenHali }>;
const BEKLEYEN: ReadonlySet<GidenHali> = new Set(['hazir', 'yukleniyor']), REPLIK_HALI: Record<GidenHali, OdaReplikHali | null> = { hazir: 'bekliyor', yukleniyor: 'bekliyor', yuklendi: 'gitti', alindi: 'yonetmende', gonderilemedi: null };
const HAL_SIRASI: readonly OdaReplikHali[] = ['bekliyor', 'gitti', 'yonetmende'];
function bekleyenler(p: Proje, gidenler: Gidenler): BitenTekrar[] { return [...yeniBitenler(p, new Set(gidenler.keys())), ...[...gidenler].flatMap(([alim, g]) => BEKLEYEN.has(g.hal) ? [{ replik: g.replik, alim }] : [])]; }
export function uyeDurumu(p: Proje, d: { karakterler: readonly Kimlik[]; kayitta: boolean; gidenler: Gidenler }): UyeDurumu {
  const kendi = new Set(d.karakterler), l = p.replikler.filter(r => kendi.has(r.karakter) && r.durum !== 'gereksiz' && r.metin.trim()), b = bekleyenler(p, d.gidenler);
  return { karakterler: [...kendi].slice(0, ODA_SINIR.karakter), kayitta: d.kayitta, tamam: l.filter(r => kayitliMi(r.durum)).length, toplam: l.length, yolda: b.length, yoldakiler: [...new Set(b.map(x => x.replik))].slice(0, ODA_SINIR.yoldaki) };
}
export function oyuncuHalleri(p: Proje, gidenler: Gidenler): Record<Kimlik, OdaReplikHali> {
  const c: Record<Kimlik, OdaReplikHali> = {}, gonderilebilir = new Set(yeniBitenler(p, new Set(gidenler.keys())).map(x => x.alim));
  for (const { replik, alim } of duyulanTekrarlar(p)) {
    const kayit = gidenler.get(alim), g = kayit?.replik === replik ? kayit : undefined, hal = g ? REPLIK_HALI[g.hal] : gonderilebilir.has(alim) ? 'bekliyor' : null, e = c[replik];
    if (hal && (e === undefined || HAL_SIRASI.indexOf(hal) < HAL_SIRASI.indexOf(e))) c[replik] = hal;
  }
  return c;
}
export function yonetmenHalleri(p: Proje, durumlar: Iterable<UyeDurumu | null>, gelenler: Iterable<Kimlik>): Record<Kimlik, OdaReplikHali> {
  const yolda = new Set(gelenler);
  for (const d of durumlar) for (const r of d?.yoldakiler ?? []) yolda.add(r);
  return Object.fromEntries(p.replikler.filter(r => yolda.has(r.id)).map(r => [r.id, 'yolda' as const]));
}

export interface CozukUye extends Omit<SunucuUyesi, 'kunye' | 'durum'> { ad: string; durum: UyeDurumu | null }
export const uyeCoz = (a: OdaAnahtarlari, { kunye: k, durum: d, ...u }: SunucuUyesi): CozukUye => ({ ...u, ad: kunyeAc(a, u.uye, k)?.ad ?? odaAdi(''), durum: d === null ? null : durumAc(a, u.uye, d) });
export function odaKisileri(uyeler: readonly CozukUye[], ben: UyeKimligi): OdaKisisi[] {
  const adlar = adlariDagit(uyeler);
  return [...uyeler].sort((a, b) => a.sira - b.sira).map(({ uye: id, rol, bagli, sonGorulme, durum: d }) => ({ uye: id, ad: adlar.get(id)!, ben: id === ben, yonetmen: rol === 'yonetmen', bagli, sonGorulme: sonGorulme > 0 ? new Date(sonGorulme).toISOString() : null,
    kayitta: bagli && (d?.kayitta ?? false), karakterler: d?.karakterler ?? [], tamam: d?.tamam ?? 0, toplam: d?.toplam ?? 0, yolda: d?.yolda ?? 0 }));
}
export interface OdaHali {
  p: Proje; ben: UyeKimligi; yonetmen: boolean; sunucu: string; baglanti: OdaBaglantisi; neden: OdaNedeni | null; sorun: OdaSorunu | null; uyeler: readonly CozukUye[];
  gidenler: Gidenler; gidisBekler: boolean; gidenOran: number | null; gelenler: readonly Kimlik[]; gelenOran: number | null; gelenBekler: boolean;
  video: OdaDurumu['video']; videoDegisti: boolean; degisiklik: number; kendiliginden: boolean;
}
export function odaDurumu(h: OdaHali): OdaDurumu {
  const kapandi = h.neden === 'kapandi', gitmez: readonly OdaReplikHali[] = kapandi ? ['bekliyor', 'gitti'] : h.neden === 'atildin' ? ['bekliyor'] : [];
  const gitmeyen = h.yonetmen ? Number(h.gidisBekler) : bekleyenler(h.p, h.gidenler).length + [...h.gidenler.values()].filter(g => g.hal === 'gonderilemedi' || (kapandi && g.hal === 'yuklendi')).length;
  return { proje: h.p.id, yonetmen: h.yonetmen, sunucu: h.sunucu, baglanti: h.baglanti, neden: h.neden, sorun: h.sorun, kisiler: odaKisileri(h.uyeler, h.ben),
    giden: { sayi: gitmeyen, oran: gitmeyen ? h.gidenOran : null }, gelen: h.yonetmen ? { sayi: h.gelenler.length, oran: h.gelenler.length ? h.gelenOran : null, bekler: h.gelenBekler } : { sayi: 0, oran: null, bekler: false },
    video: h.video, videoDegisti: h.yonetmen && h.videoDegisti, degisiklik: h.yonetmen ? h.degisiklik : 0, kendiliginden: h.kendiliginden,
    replikler: h.yonetmen ? yonetmenHalleri(h.p, h.uyeler.map(u => u.durum), h.gelenler) : Object.fromEntries(Object.entries(oyuncuHalleri(h.p, h.gidenler)).filter(([, hal]) => !gitmez.includes(hal))) };
}
