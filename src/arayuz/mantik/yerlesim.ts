import type { Iz, Kimlik } from '../../ortak/proje.ts';
import type { PanelAdi, PanelHali } from '../durum.ts';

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

export const PANEL_INCE = 37, ODA_EN_AZ = 150;
export const panelYeri = (h: PanelHali, enAz: number): number => (h === 'acik' ? enAz + 1 : h === 'ince' ? PANEL_INCE : 0);
export const odaBoyu = (istenen: number | undefined, pencere: number, enCok: number): number => Math.round(Math.max(ODA_EN_AZ, Math.min(enCok, istenen ?? Math.min(340, pencere * 0.5 - 150))));
const DUZELT_EN_AZ: Partial<Record<PanelAdi, number>> = { ozellikler: 110, alimlar: 150, oda: ODA_EN_AZ }, DUZELT_VIDEO = 138;
export function gorunenPaneller(pn: Record<PanelAdi, PanelHali>, s: { odada: boolean; duzelt: boolean; pencere: number; sira: readonly PanelAdi[] }): Record<PanelAdi, PanelHali> {
  if (!s.odada) return { ...pn, oda: 'gizli' };
  if (!s.duzelt || pn.oda !== 'acik') return pn;
  const y = { ...pn };
  let yer = s.pencere - (s.pencere < 800 ? 136 : 156) - DUZELT_VIDEO;
  for (const a of Object.keys(DUZELT_EN_AZ) as PanelAdi[]) if (pn[a] !== 'gizli') yer -= PANEL_INCE;
  for (const a of s.sira) { const enAz = DUZELT_EN_AZ[a]; if (enAz === undefined || pn[a] !== 'acik') continue; const ek = enAz + 1 - PANEL_INCE; if (ek <= yer) yer -= ek; else y[a] = 'ince'; }
  return y;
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
