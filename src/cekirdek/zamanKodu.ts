import type { Kesir, Ornek } from '../ortak/proje.ts';

const taban = (a: bigint, b: bigint): bigint => (a % b !== 0n && (a < 0n) !== (b < 0n) ? a / b - 1n : a / b);

export function kareyeCevir(ornek: Ornek, oran: number, hiz: Kesir): number {
  return Number(taban(BigInt(Math.floor(ornek)) * BigInt(hiz.pay), BigInt(oran) * BigInt(hiz.payda)));
}
export function karedenOrnek(kare: number, oran: number, hiz: Kesir): Ornek {
  return -Number(taban(-BigInt(Math.floor(kare)) * BigInt(oran) * BigInt(hiz.payda), BigInt(hiz.pay))) || 0;
}
export function saatYaz(ornek: Ornek, oran: number): string {
  const ms = Math.round(Math.abs(ornek) * 1000 / oran), iki = (n: number): string => String(n).padStart(2, '0');
  const sn = Math.floor(ms / 1000);
  return `${ornek < 0 && ms > 0 ? '-' : ''}${iki(Math.floor(sn / 3600))}:${iki(Math.floor(sn / 60) % 60)}:${iki(sn % 60)}.${String(ms % 1000).padStart(3, '0')}`;
}
export const msOrnek = (ms: number, oran: number): Ornek => Math.round(ms * oran / 1000);
