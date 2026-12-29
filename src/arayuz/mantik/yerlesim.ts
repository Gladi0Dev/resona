import type { Iz, Kimlik } from '../../ortak/proje.ts';

export interface Bolme { enAz: number; varsayilan: number; istenen?: number | undefined }
export interface Pay { boy: number; enCok: number }
export function paylastir(toplam: number, esnekEnAz: number, l: readonly Bolme[]): Pay[] {
  const yer = Math.max(0, toplam - esnekEnAz);
  let b = l.map(x => Math.max(x.enAz, Math.round(x.istenen ?? x.varsayilan)));
  const fazla = b.reduce((t, x) => t + x, 0) - yer, bol = b.map((x, i) => x - l[i]!.enAz), bolT = bol.reduce((t, x) => t + x, 0);
  if (fazla > 0 && bolT > 0) { const o = Math.min(1, fazla / bolT); b = b.map((x, i) => Math.floor(x - bol[i]! * o)); }
  const hepsi = b.reduce((t, x) => t + x, 0);
  return b.map((boy, i) => ({ boy, enCok: Math.max(boy, l[i]!.enAz, yer - (hepsi - boy)) }));
}

export const IZ_BOY: [number, number] = [60, 320];
export interface IzYerleri { ust: number[]; boy: number[]; alt: number[]; toplam: number }
export function izYerleri(izler: readonly Pick<Iz, 'id'>[], izBoy: number, ozel: Readonly<Record<Kimlik, number>>, katlar: { iz: Kimlik; boy: number } | null = null): IzYerleri {
  const y: IzYerleri = { ust: [], boy: [], alt: [], toplam: 0 };
  for (const z of izler) { const b = Math.min(IZ_BOY[1], Math.max(IZ_BOY[0], ozel[z.id] ?? izBoy)), a = katlar?.iz === z.id ? katlar.boy : 0; y.ust.push(y.toplam); y.boy.push(b); y.alt.push(a); y.toplam += b + a; }
  return y;
}
export function izSirasi(yer: IzYerleri, y: number, dikey: number): number {
  const k = y + dikey;
  if (k < 0) return -1;
  for (let i = 0; i < yer.ust.length; i++) if (k < yer.ust[i]! + yer.boy[i]! + yer.alt[i]!) return i;
  return yer.ust.length;
}
