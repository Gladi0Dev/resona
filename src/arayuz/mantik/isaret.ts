import type { Isaret } from '../../ortak/proje.ts';
import { pikselde, type Gorunum } from './gorunum.ts';

export const ISARET_BOY = 22;
const EN_DAR = 10, EN_GENIS = 180, YAKIN = 6;

const siralilar = new WeakMap<readonly Isaret[], readonly Isaret[]>();
export function siraliIsaretler(l: readonly Isaret[]): readonly Isaret[] {
  let s = siralilar.get(l);
  if (!s) siralilar.set(l, s = [...l].sort((a, b) => a.konum - b.konum));
  return s;
}

export const sonIsaret = (l: readonly Isaret[]): number => siraliIsaretler(l).at(-1)?.konum ?? 0;

export interface IsaretYeri { i: Isaret; x: number; w: number }
export function isaretYerleri(l: readonly Isaret[], g: Gorunum, en: number, olc: (ad: string) => number): IsaretYeri[] {
  const c: IsaretYeri[] = [];
  for (const i of siraliIsaretler(l)) {
    const x = pikselde(g, i.konum);
    if (x > en) break;
    if (x >= -EN_GENIS) c.push({ i, x, w: 0 });
  }
  c.forEach((y, n) => { const yer = (c[n + 1]?.x ?? Infinity) - y.x - 2; y.w = yer <= EN_DAR ? EN_DAR : Math.max(EN_DAR, Math.min(EN_GENIS, olc(y.i.ad) + 14, yer)); });
  return c.filter(y => y.x + y.w >= 0);
}
export const isaretBul = (l: readonly IsaretYeri[], x: number): Isaret | null => l.findLast(y => x >= y.x - 3 && x <= y.x + y.w)?.i ?? null;

export function isaretYakin(l: readonly Isaret[], g: Gorunum, x: number): Isaret | null {
  let iyi: Isaret | null = null, uzak = YAKIN + 1e-6;
  for (const i of l) { const u = Math.abs(pikselde(g, i.konum) - x); if (u < uzak) { iyi = i; uzak = u; } }
  return iyi;
}
export const komsuIsaret = (l: readonly Isaret[], konum: number, yon: 1 | -1, pay: number): Isaret | null =>
  (yon > 0 ? siraliIsaretler(l).find(i => i.konum > konum) : siraliIsaretler(l).findLast(i => i.konum < konum - pay)) ?? null;
