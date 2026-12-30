export interface OtoNokta { neden: string; zaman: string; dosya: string }
const DK = 60_000, SAAT = 60 * DK, GUN = 24 * SAAT;
export const OTO_ARA = 10 * DK, OTO_EN_AZ = 5;
const gunNo = (ms: number): number => { const t = new Date(ms); return Date.UTC(t.getFullYear(), t.getMonth(), t.getDate()) / GUN; };

export function seyrelt<T extends { zaman: string }>(noktalar: readonly T[], simdi: number): T[] {
  const l = noktalar.map((x, i) => ({ x, i, ms: Date.parse(x.zaman) })).filter(e => Number.isFinite(e.ms)).sort((a, b) => b.ms - a.ms || b.i - a.i), dolu = new Set<string>();
  return l.filter(({ ms }, i) => {
    const yas = simdi - ms, dilim = yas < 2 * SAAT ? `d${Math.floor(ms / (2 * DK))}` : yas < GUN ? `y${Math.floor(ms / (30 * DK))}` : yas < 30 * GUN ? `g${gunNo(ms)}` : 'eski';
    const yeni = dilim !== 'eski' && !dolu.has(dilim);
    dolu.add(dilim);
    return yeni || i < OTO_EN_AZ;
  }).map(e => e.x).reverse();
}
