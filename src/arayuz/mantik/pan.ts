import { kis } from './gorunum.ts';

export const PAN_ESIK = 3;
const MIKNATIS = 0.04, INCE = 0.2;
export const panYuvarla = (v: number): number => Math.round(kis(v, -1, 1) * 100) / 100 + 0;
export function panYaz(v: number): string {
  const n = Math.round(Math.abs(v) * 100);
  return n === 0 ? 'Orta' : `${v < 0 ? 'Sol' : 'Sağ'} ${n}`;
}
export function panSuruk(ilk: number, piksel: number, ince: boolean): number {
  const v = ilk + (piksel / 100) * (ince ? INCE : 1);
  return !ince && Math.abs(v) < MIKNATIS ? 0 : panYuvarla(v);
}
export function panTus(v: number, tus: string, ince: boolean): number | null {
  const y = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[tus];
  return y !== undefined ? panYuvarla(v + y * (ince ? 0.01 : 0.05)) : tus === 'Home' ? -1 : tus === 'End' ? 1 : null;
}
