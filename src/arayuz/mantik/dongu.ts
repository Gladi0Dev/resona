import type { Kimlik, Proje, Replik } from '../../ortak/proje.ts';
import { klipAlimi } from './replik.ts';

export type Aralik = [number, number];
export const EN_AZ_DONGU_SN = 0.3, REPLIK_PAYI_SN = 0.3;

export function donguAraligi(p: Proje, s: { ekran: 'kayit' | 'duzelt' | 'guzel'; cizilen: Aralik | null; replik: Kimlik | null; secili: ReadonlySet<Kimlik> }): Aralik | null {
  if (s.cizilen) return s.cizilen;
  const klipler = s.ekran === 'duzelt' ? p.klipler.filter(k => s.secili.has(k.id)) : [], r = p.replikler.find(x => x.id === s.replik), pay = REPLIK_PAYI_SN * p.oran;
  const a: Aralik | null = klipler.length ? [Math.min(...klipler.map(k => k.bas)), Math.max(...klipler.map(k => k.bas + k.uzunluk))] : r ? [r.giris - pay, r.cikis + pay] : null;
  if (!a) return null;
  const bas = Math.max(0, Math.round(a[0]));
  return [bas, Math.max(Math.round(a[1]), bas + Math.ceil(EN_AZ_DONGU_SN * p.oran))];
}
export function cizilenAralik(a: number, b: number, oran: number): Aralik | null {
  const bas = Math.max(0, Math.round(Math.min(a, b))), son = Math.round(Math.max(a, b));
  return son - bas >= EN_AZ_DONGU_SN * oran ? [bas, son] : null;
}
export const donguBasi = (a: Aralik, konum: number): number => konum >= a[0] && konum < a[1] ? konum : a[0];

export function sonrakiHiz(simdiki: number | null, yon: 1 | -1): number {
  if (simdiki === null || Math.sign(simdiki) !== yon) return yon;
  return yon * Math.min(8, Math.abs(simdiki) * 2);
}

export type PanelHedefi = { tur: 'replik'; replik: Replik; son: boolean } | { tur: 'bos' } | { tur: 'coklu' } | { tur: 'tekrarsiz'; ad: string };
export function panelRepligi(p: Proje, s: { ekran: 'kayit' | 'duzelt' | 'guzel'; secili: ReadonlySet<Kimlik>; replik: Kimlik | null; sonKayit: Kimlik | null }): PanelHedefi {
  const l = s.ekran === 'duzelt' ? p.klipler.filter(k => s.secili.has(k.id)) : [];
  if (l.length) {
    const r = new Map(l.map(k => { const x = klipAlimi(p, k).replik; return [x?.id ?? null, x] as const; }));
    if (r.size > 1) return { tur: 'coklu' };
    const tek = [...r.values()][0];
    return tek ? { tur: 'replik', replik: tek, son: false } : { tur: 'tekrarsiz', ad: l[0]!.ad };
  }
  const r = p.replikler.find(x => x.id === (s.replik ?? s.sonKayit));
  return r ? { tur: 'replik', replik: r, son: s.replik === null } : { tur: 'bos' };
}
