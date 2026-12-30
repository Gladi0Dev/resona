import type { Kimlik, Proje } from '../../ortak/proje.ts';
import { seritDizini, type SeritKlip } from './serit.ts';

export const HARITA_CETVEL = 20, HARITA_KENAR = 3, SERIT_COK = 30;
export const haritaBoyu = (ekran: number): number => Math.round(Math.min(150, Math.max(104, ekran * 0.11)));
export function haritaUzunlugu(uzunluk: number, konum: number, oran: number): number {
  const u = konum <= uzunluk ? uzunluk : Math.ceil((konum + oran) / (oran * 10)) * oran * 10;
  return (Math.max(u, 1) * 1.02) / 1.1;
}
export interface HaritaSeridi { iz: Kimlik; ust: number; boy: number }
export function haritaSeritleri(izler: readonly { id: Kimlik }[], boy: number): HaritaSeridi[] {
  const n = izler.length, h = n ? Math.min(SERIT_COK, Math.max(0, boy - HARITA_KENAR * 2) / n) : 0, ara = h >= 6 ? 1 : 0;
  return izler.map((z, i) => ({ iz: z.id, ust: Math.round(HARITA_KENAR + i * h), boy: Math.max(1, Math.floor(h) - ara) }));
}
export function izeGore(p: Proje): Map<Kimlik, SeritKlip[]> {
  const d = seritDizini(p), m = new Map<Kimlik, SeritKlip[]>();
  for (const o of [...d.ozgun, ...d.kayitlar]) { const l = m.get(o.k.iz); if (l) l.push(o); else m.set(o.k.iz, [o]); }
  return m;
}
