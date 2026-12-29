import type { SesKipi } from '../ortak/sozlesme.ts';

export interface AygitAyari { kanallar?: number[]; arabellek?: number; oneri?: number }
export interface SesTercihi { giris: string | null; girisKip: SesKipi; cikis: string | null; aygitlar?: Record<string, AygitAyari>; asioSupheli?: string | null }
export const BOS_TERCIH: SesTercihi = { giris: null, girisKip: 'paylasimli', cikis: null };
const EN_COK_AYGIT = 50;

export const kanallarGecerli = (v: unknown): v is number[] => Array.isArray(v) && v.length >= 1 && v.length <= 2 && v.every(x => Number.isInteger(x) && x >= 0 && x < 64);
export const ayarAnahtari = (kip: SesKipi, id: string | null): string => `${kip}|${id ?? ''}`;
export function ayarKoy(l: Record<string, AygitAyari> | undefined, anahtar: string, ek: AygitAyari): Record<string, AygitAyari> {
  const kalan = Object.entries(l ?? {}).filter(([a]) => a !== anahtar).slice(-(EN_COK_AYGIT - 1));
  return Object.fromEntries([...kalan, [anahtar, { ...l?.[anahtar], ...ek }]]);
}

const yazi = (s: unknown): string | null => typeof s === 'string' && s.length < 1000 ? s : null;
const boy = (s: unknown): number | undefined => Number.isInteger(s) && (s as number) > 0 && (s as number) <= 65536 ? s as number : undefined;
export function sesTercihiOku(v: unknown): SesTercihi {
  if (typeof v !== 'object' || v === null) return { ...BOS_TERCIH };
  const x = v as Record<string, unknown>, giris = yazi(x['giris']), kip: SesKipi = x['girisKip'] === 'ozel' ? 'ozel' : x['girisKip'] === 'asio' && giris !== null ? 'asio' : 'paylasimli';
  const t: SesTercihi = { giris, girisKip: kip, cikis: yazi(x['cikis']) }, supheli = yazi(x['asioSupheli']);
  if (supheli !== null) t.asioSupheli = supheli;
  if (typeof x['aygitlar'] === 'object' && x['aygitlar'] !== null) {
    const l: [string, AygitAyari][] = [];
    for (const [a, d] of Object.entries(x['aygitlar'] as Record<string, unknown>).slice(-EN_COK_AYGIT)) {
      if (yazi(a) === null || typeof d !== 'object' || d === null) continue;
      const { kanallar, arabellek, oneri } = d as Record<string, unknown>, n: AygitAyari = {}, ab = boy(arabellek), on = boy(oneri);
      if (kanallarGecerli(kanallar)) n.kanallar = kanallar;
      if (ab && on) { n.arabellek = ab; n.oneri = on; }
      if (Object.keys(n).length) l.push([a, n]);
    }
    if (l.length) t.aygitlar = Object.fromEntries(l);
  }
  return t;
}
