import type { DonusAyari, GidisAyari } from '../ortak/paket.ts';
import type { AyirAyari, GuzelAyar, Islem, Karsilastirma, Degisiklik, SesKipi } from '../ortak/sozlesme.ts';
import { ODA_SINIR, type OdaAcAyari } from '../ortak/oda.ts';
import { guzelAyarOku } from '../cekirdek/guzellestir.ts';
import { ODA_KIMLIGI } from '../cekirdek/oda.ts';
import { islemOku } from '../cekirdek/sema.ts';
import { kanallarGecerli } from './ses-tercihi.ts';

export class SemaHatasi extends Error {}
export type Denet<T> = (v: unknown, yer: string) => T;
const ret = (yer: string, ne: string): never => { throw new SemaHatasi(`${yer}: ${ne}`); };

export const KIMLIK = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export const EN_COK_ORNEK = 4e10;
const EN_COK_DEGISIKLIK = 100_000;

export const dizge = (enCok: number, enAz = 0): Denet<string> => (v, y) => typeof v === 'string' && v.length <= enCok && v.length >= enAz ? v : ret(y, 'dizge değil ya da boyu uygun değil');
export const kimlik: Denet<string> = (v, y) => typeof v === 'string' && KIMLIK.test(v) ? v : ret(y, 'kimlik değil');
export const sayi = (enAz: number, enCok: number): Denet<number> => (v, y) => typeof v === 'number' && Number.isFinite(v) && v >= enAz && v <= enCok ? v : ret(y, 'sayı sınır dışında');
export const tam = (enAz: number, enCok: number): Denet<number> => (v, y) => Number.isSafeInteger(v) && (v as number) >= enAz && (v as number) <= enCok ? v as number : ret(y, 'tamsayı sınır dışında');
export const ornek = tam(0, EN_COK_ORNEK);
export const mantik: Denet<boolean> = (v, y) => typeof v === 'boolean' ? v : ret(y, 'doğru ya da yanlış değil');
export const secenek = <T extends string | number>(...s: T[]): Denet<T> => (v, y) => s.includes(v as T) ? v as T : ret(y, 'seçenek geçersiz');
export const bosOlur = <T>(d: Denet<T>): Denet<T | null> => (v, y) => v === null || v === undefined ? null : d(v, y);
export const dilim: Denet<[number, number] | null> = (v, y) => {
  if (v === null || v === undefined) return null;
  if (!Array.isArray(v) || v.length !== 2) return ret(y, 'aralık değil');
  const a = ornek(v[0], y), b = ornek(v[1], y);
  return a < b ? [a, b] : ret(y, 'aralık boş');
};
export const ayirAyari: Denet<AyirAyari> = (v, y) => {
  const o = v as Record<string, unknown> | null, l = o?.izler;
  if (!o || typeof o !== 'object' || !Array.isArray(l) || !l.length || l.length > 10_000) return ret(y, 'ayar geçersiz');
  return { islenmis: mantik(o.islenmis, `${y}.islenmis`), bit: secenek<24 | 32>(24, 32)(o.bit, `${y}.bit`), izler: l.map(x => kimlik(x, `${y}.izler`)) };
};
const paketAyari = (v: unknown, y: string): Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Record<string, unknown> : ret(y, 'ayar geçersiz');
export const gidisAyari: Denet<GidisAyari> = (v, y) => {
  const o = paketAyari(v, y), l = o.karakterler;
  if (!Array.isArray(l) || l.length > 10_000) return ret(y, 'karakterler geçersiz');
  return { kisi: dizge(200, 1)(o.kisi, `${y}.kisi`), video: mantik(o.video, `${y}.video`), karakterler: l.map(x => kimlik(x, `${y}.karakterler`)) };
};
export const donusAyari: Denet<DonusAyari> = (v, y) => { const o = paketAyari(v, y); return { kisi: dizge(200, 1)(o.kisi, `${y}.kisi`), hepsi: mantik(o.hepsi, `${y}.hepsi`) }; };
export const kimlikListesi: Denet<string[]> = (v, y) => Array.isArray(v) && v.length <= ODA_SINIR.karakter ? v.map(x => kimlik(x, y)) : ret(y, 'kimlik listesi geçersiz');
export const odaUyesi: Denet<string> = (v, y) => typeof v === 'string' && ODA_KIMLIGI.test(v) ? v : ret(y, 'üye kimliği değil');
export const odaAdi: Denet<string> = (v, y) => typeof v === 'string' && v.length <= 2 * ODA_SINIR.ad && v.trim() && [...v].length <= ODA_SINIR.ad ? v : ret(y, 'ad geçersiz');
export const davetMetni: Denet<string | null> = bosOlur(dizge(ODA_SINIR.davet));
export const odaAcAyari: Denet<OdaAcAyari> = (v, y) => { const o = paketAyari(v, y); return { ad: odaAdi(o.ad, `${y}.ad`), video: mantik(o.video, `${y}.video`), sunucuKodu: bosOlur(dizge(ODA_SINIR.sunucuKodu))(o.sunucuKodu, `${y}.sunucuKodu`) }; };
export const klipListesi: Denet<string[]> = (v, y) => Array.isArray(v) && v.length > 0 && v.length <= EN_COK_DEGISIKLIK ? v.map(x => kimlik(x, y)) : ret(y, 'klip listesi geçersiz');
export const guzelAyari: Denet<GuzelAyar> = (v, y) => guzelAyarOku(v) ?? ret(y, 'ayar geçersiz');
export const karsilastirma: Denet<Karsilastirma> = (v, y) => { const o = v as Record<string, unknown> | null; return o && typeof o === 'object' ? { klipler: klipListesi(o['klipler'], y), taraf: secenek<'once' | 'sonra'>('once', 'sonra')(o['taraf'], y) } : ret(y, 'karşılaştırma geçersiz'); };
export const sarmaHizi: Denet<number> = secenek(-8, -4, -2, -1, 1, 2, 4, 8);
export const kip: Denet<SesKipi> = secenek<SesKipi>('paylasimli', 'ozel', 'asio', 'sahte');
export const kanallar: Denet<number[]> = (v, y) => kanallarGecerli(v) ? v : ret(y, 'kanal listesi geçersiz');

const ARAYUZ_TABLO = new Set<Degisiklik['tablo']>(['proje', 'karakterler', 'replikler', 'alimlar', 'izler', 'klipler', 'isaretler', 'master']);
const PROJE_ALAN = new Set(['ad', 'zamanKodu', 'panYasasi']);

export const islem: Denet<Islem> = (v, y) => {
  let i: Islem;
  for (const a of ['geri', 'ileri', 'kalici'] as const) { const l = (v as Record<string, unknown> | null)?.[a]; if (Array.isArray(l) && l.length > EN_COK_DEGISIKLIK) ret(y, 'işlem çok büyük'); }
  try { i = islemOku(v); } catch (h) { return ret(y, h instanceof Error ? h.message : 'işlem geçersiz'); }
  for (const d of [...i.geri, ...i.ileri, ...(i.kalici ?? [])]) {
    if (!ARAYUZ_TABLO.has(d.tablo)) ret(y, `${d.tablo} tablosu arayüzden değiştirilemez`);
    if (d.tablo === 'proje' && !PROJE_ALAN.has(d.alan ?? '')) ret(y, 'proje alanı değiştirilemez');
  }
  return i;
};
