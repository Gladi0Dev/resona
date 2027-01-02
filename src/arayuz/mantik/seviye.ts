import { TAVAN_USTU, type Db } from '../../ortak/proje.ts';

export const dbye = (tepe: number): number => (tepe > 0 ? 20 * Math.log10(tepe) : -Infinity);
export const olcekYeri = (db: number): number => Math.min(1, Math.max(0, (db + 60) / 60));

export type Bolge = 'sessiz' | 'az' | 'karar' | 'yuksek' | 'tasti' | 'patladi';
export const AZ_DB = -24, YUKSEK_DB = -6, SESSIZ_DB = -50;
export function bolge(tepe: number, kirpma: boolean, yuzer = false): Bolge {
  const d = dbye(tepe);
  return tepe > TAVAN_USTU ? 'tasti' : kirpma || (!yuzer && d >= -0.1) ? 'patladi' : d > YUKSEK_DB ? 'yuksek' : d >= AZ_DB ? 'karar' : d > SESSIZ_DB ? 'az' : 'sessiz';
}

export interface SessizlikTakibi { mikrofon: string; bas: number; son: number; duyuldu: boolean }
export const TAKIP_YOK: SessizlikTakibi = { mikrofon: '', bas: 0, son: -Infinity, duyuldu: false };
export const TAM_SESSIZ = 1e-6, OLU_ILK_MS = 1500, OLU_SONRA_MS = 10000, OLCER_ARA_MS = 2000;
export function sessizligiIzle(t: SessizlikTakibi, mikrofon: string, tepe: number, simdi: number): SessizlikTakibi {
  const surer = t.mikrofon === mikrofon && simdi - t.son < OLCER_ARA_MS, duyulur = tepe > TAM_SESSIZ;
  return { mikrofon, son: simdi, bas: surer && !duyulur ? t.bas : simdi, duyuldu: duyulur || (surer && t.duyuldu) };
}
export const mikrofonOlu = (t: SessizlikTakibi): boolean => t.son - t.bas >= (t.duyuldu ? OLU_SONRA_MS : OLU_ILK_MS);

export const surguden = (s: number): Db => {
  if (s <= 0) return '-inf';
  const x = 1 - s / 75, d = s >= 75 ? ((s - 75) / 25) * 12 : -(12 * x + 48 * x * x);
  return Math.round(d * 10) / 10 + 0;
};
export const surguye = (d: Db): number => {
  if (d === '-inf' || d <= -60) return 0;
  return d >= 0 ? Math.min(100, 75 + (d / 12) * 25) : 75 * (1 - (Math.sqrt(144 - 192 * d) - 12) / 96);
};
