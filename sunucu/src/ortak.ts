import { ODA_PROTOKOL, ODA_SINIR, type OdaDosyaTuru, type OdaHataKodu, type OdaHatasi } from '../../src/ortak/oda.ts';

export class Red extends Error {
  constructor(readonly kod: OdaHataKodu, readonly bekleSn?: number) { super(kod); }
}
export type Ret = { kod: OdaHataKodu; bekleSn?: number };
export type Sonuc<T> = { deger: T } | { hata: Ret };

const DURUM: Record<OdaHataKodu, number> = {
  gecersiz: 400, yetki: 401, rol: 403, atildin: 403, katilimKapali: 403, yok: 404, farkli: 409, bastan: 409, dolu: 409,
  silindi: 410, buyuk: 413, surum: 426, yavas: 429, ic: 500, kota: 507,
};
export const BASLIK = { 'Resona-Protokol': String(ODA_PROTOKOL), 'Cache-Control': 'no-store' };
export const jsonYaniti = (v: unknown, durum = 200): Response => Response.json(v, { status: durum, headers: BASLIK });
export const hataYaniti = ({ kod, bekleSn }: Ret): Response =>
  jsonYaniti({ kod, tekrar: kod === 'yavas' || kod === 'ic', ...(bekleSn === undefined ? {} : { bekleSn }) } satisfies OdaHatasi, DURUM[kod]);
export const gunluk = (uc: string, kod: string): void => console.error(JSON.stringify({ uc, kod }));
export const redOku = (e: unknown, uc: string): Ret => {
  if (e instanceof Red) return { kod: e.kod, ...(e.bekleSn === undefined ? {} : { bekleSn: e.bekleSn }) };
  gunluk(uc, 'ic');
  return { kod: 'ic' };
};

export const kimlikMi = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v);
export const ozetMi = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{64}$/.test(v);
export const kutuMu = (v: unknown, enCok: number): v is string =>
  typeof v === 'string' && v.length > 0 && v.length <= enCok && v.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(v);
export const turMu = (v: unknown): v is OdaDosyaTuru => v === 'gidis' || v === 'video' || v === 'donus';

export async function ozet(onaltilik: string): Promise<string> {
  const b = new Uint8Array(onaltilik.length / 2);
  for (let i = 0; i < b.length; i++) b[i] = parseInt(onaltilik.slice(i * 2, i * 2 + 2), 16);
  return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', b)), x => x.toString(16).padStart(2, '0')).join('');
}
export const ayni = (a: string, b: string): boolean => {
  const k = new TextEncoder(), x = k.encode(a), y = k.encode(b);
  return x.byteLength === y.byteLength && crypto.subtle.timingSafeEqual(x, y);
};

export const parcaSayisi = (boy: number): number => Math.ceil(boy / ODA_SINIR.parcaDuz);
export const sifreliBoy = (boy: number): number => boy + parcaSayisi(boy) * ODA_SINIR.etiket;
export const parcaBoyu = (boy: number, no: number): number =>
  no < parcaSayisi(boy) ? ODA_SINIR.parca : boy - (no - 1) * ODA_SINIR.parcaDuz + ODA_SINIR.etiket;
