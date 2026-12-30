import type { Kesir, Video } from '../../ortak/proje.ts';

export interface SaatAni { caliyor: boolean; konum: number; anMs: number; hiz?: number; dongu?: readonly [number, number] | null }
export function hamKonum(s: SaatAni, simdiMs: number, oran: number): number {
  if (!s.caliyor) return s.konum;
  const gecen = Math.min(1000, Math.max(0, simdiMs - s.anMs));
  const k = s.konum + (gecen * oran * (s.hiz ?? 1)) / 1000, d = s.dongu;
  return d && s.konum < d[1] && k >= d[1] ? d[0] + ((k - d[0]) % (d[1] - d[0])) : k;
}
export const anlikKonum = (s: SaatAni, simdiMs: number, oran: number): number => s.caliyor ? Math.max(0, hamKonum(s, simdiMs, oran)) : s.konum;

export function videoSaniyesi(v: Pick<Video, 'bas' | 'uzunluk' | 'ilkKare'>, konum: number, oran: number, hiz: Kesir | null): number | null {
  const t = konum - v.bas;
  if (t < 0 || t > v.uzunluk) return null;
  return t / oran + (hiz ? (v.ilkKare * hiz.payda) / hiz.pay : 0);
}
export function kareOrtasi(sn: number, hiz: Kesir | null): number {
  if (!hiz) return sn;
  const kare = Math.floor((sn * hiz.pay) / hiz.payda + 1e-3);
  return ((kare + 0.5) * hiz.payda) / hiz.pay;
}

export const ATLAMA_SN = 0.25;
const EN_AZ_OLCUM = 6, HIZ_FARKI = 0.1;
export class Esleyici {
  private olcum: number[] = []; private hiz = 1; private bitisMs = 0; private bekleMs = 0; private ardisik = 0; private ilk = true; private duzeltildi = false;
  baslamaPayi = 0.045;
  private durmaPayi = 0.035;

  basla(simdiMs: number): void { this.olcum = []; this.hiz = 1; this.bekleMs = simdiMs + 150; this.ardisik = 0; this.ilk = true; this.duzeltildi = false; }
  kare(simdiMs: number, fark: number): void {
    if (this.hiz !== 1 || simdiMs < this.bekleMs) return;
    this.olcum.push(fark);
    if (this.olcum.length > 12) this.olcum.shift();
  }
  adim(simdiMs: number, kareSn: number): number | 'atla' {
    if (this.hiz !== 1) {
      if (simdiMs >= this.bitisMs) { this.hiz = 1; this.olcum = []; this.bekleMs = simdiMs + 800; }
      return this.hiz;
    }
    if (this.olcum.length < EN_AZ_OLCUM) return 1;
    const l = [...this.olcum].sort((a, b) => a - b), fark = l[l.length >> 1]!, b = Math.abs(fark);
    if (b > ATLAMA_SN) return 'atla';
    if (this.ilk) { this.baslamaPayi = Math.min(0.15, Math.max(0, this.baslamaPayi + fark * 0.5)); this.ilk = false; }
    if (this.duzeltildi) { this.durmaPayi = Math.min(0.1, Math.max(0, this.durmaPayi + fark * 0.5)); this.duzeltildi = false; }
    if (b <= Math.max(0.01, kareSn * 0.3)) { this.ardisik = 0; return 1; }
    const kazanc = fark + this.durmaPayi;
    this.hiz = kazanc < 0 ? 1 - HIZ_FARKI : 1 + HIZ_FARKI;
    this.bitisMs = simdiMs + Math.max(20, (Math.abs(kazanc) / HIZ_FARKI) * 1000);
    this.duzeltildi = true;
    if (++this.ardisik > 3) { this.hiz = 1; this.olcum = []; this.duzeltildi = false; this.bekleMs = simdiMs + 5000; }
    return this.hiz;
  }
}
