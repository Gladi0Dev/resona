import type { Klip } from '../../ortak/proje.ts';
import { sayiYaz } from './yazim.ts';

export type FadeKenari = 'giris' | 'cikis';
export const FADE_ADI: Record<FadeKenari, string> = { giris: 'Yumuşak giriş', cikis: 'Yumuşak çıkış' };
export const TUTAMAC = 12, FADE_ESIK = 4;
const KENARDAN = 9, ARA = 2, EN_AZ_EN = 72, EN_AZ_BOY = 32, PAY = 2;
export interface Tutamaclar { giris: number; cikis: number; y: number }
export function tutamaclar(k: Pick<Klip, 'girisFade' | 'cikisFade'>, a: number, b: number, ust: number, boy: number, sik: number): Tutamaclar | null {
  if (b - a < EN_AZ_EN || boy < EN_AZ_BOY) return null;
  const sol = a + KENARDAN, sag = b - KENARDAN - TUTAMAC, g = a + (k.girisFade?.uzunluk ?? 0) / sik - TUTAMAC, c = b - (k.cikisFade?.uzunluk ?? 0) / sik;
  return { giris: Math.min(sag - TUTAMAC - ARA, Math.max(sol, g)), cikis: Math.max(sol + TUTAMAC + ARA, Math.min(sag, c)), y: ust + ARA };
}
export function tutulanKenar(t: Tutamaclar | null, x: number, y: number): FadeKenari | null {
  if (!t || y < t.y - PAY || y > t.y + TUTAMAC + PAY) return null;
  const uzak = (sol: number): number => Math.abs(x - sol - TUTAMAC / 2), g = uzak(t.giris), c = uzak(t.cikis);
  return Math.min(g, c) > TUTAMAC / 2 + PAY ? null : g <= c ? 'giris' : 'cikis';
}
export function cekilenFade(ilk: number, kenar: FadeKenari, fark: number, sik: number): number {
  const u = ilk + (kenar === 'giris' ? fark : -fark), esik = FADE_ESIK * sik;
  return u >= esik ? Math.round(u) : ilk < esik && Math.abs(fark) < esik ? ilk : 0;
}
export const sureYaz = (ornek: number, oran: number): string => { const s = ornek / oran; return `${sayiYaz(s, s > 0 && s < 0.1 ? 3 : 2)} sn`; };
export const sureKutusu = (ornek: number, oran: number): string => sayiYaz(ornek / oran, 3).replace(/0$/, '');
export function sureOku(yazi: string): number | null {
  const m = /^(\d{0,6})(?:[.,](\d{0,9}))?(?:sn|saniye)?$/i.exec(yazi.replace(/\s+/g, ''));
  return m ? Number(`${m[1] || 0}.${m[2] || 0}`) : null;
}
