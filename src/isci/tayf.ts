import type { WavDosya } from '../cekirdek/wavDosya.ts';
import { iptalBak, kanallariOku } from './akis.ts';
import { yuzdelik } from './patlama.ts';
import { guctenDb } from './suzgec.ts';

export class Fft {
  readonly n: number; private c: Float64Array; private s: Float64Array; private yer: Uint32Array;
  constructor(n: number) {
    this.n = n; const h = n / 2, bit = Math.log2(n);
    this.c = Float64Array.from({ length: h }, (_, i) => Math.cos(2 * Math.PI * i / n)); this.s = Float64Array.from({ length: h }, (_, i) => -Math.sin(2 * Math.PI * i / n));
    this.yer = Uint32Array.from({ length: n }, (_, i) => { let y = 0; for (let k = 0, x = i; k < bit; k++, x >>= 1) y = y << 1 | x & 1; return y; });
  }
  isle(re: Float64Array, im: Float64Array): void {
    const { n, c, s, yer } = this;
    for (let i = 0; i < n; i++) { const j = yer[i]!; if (j > i) { const a = re[i]!, b = im[i]!; re[i] = re[j]!; im[i] = im[j]!; re[j] = a; im[j] = b; } }
    for (let boy = 2; boy <= n; boy <<= 1) {
      const h = boy >> 1, adim = n / boy;
      for (let i = 0; i < n; i += boy) for (let k = 0, t = 0; k < h; k++, t += adim) {
        const a = i + k, b = a + h, p = c[t]!, q = s[t]!, x = re[b]! * p - im[b]! * q, y = re[b]! * q + im[b]! * p;
        re[b] = re[a]! - x; im[b] = im[a]! - y; re[a] = re[a]! + x; im[a] = im[a]! + y;
      }
    }
  }
}
export const hann = (n: number): Float64Array => Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));

export class GucTayfi {
  readonly n: number; readonly adimHz: number; readonly toplam: Float64Array; sayi = 0;
  private w: WavDosya; private f: Fft; private p: Float64Array; private re: Float64Array; private im: Float64Array; private son: Float64Array;
  constructor(w: WavDosya, n: number) { this.w = w; this.n = n; this.adimHz = w.bilgi.oran / n; this.f = new Fft(n); this.p = hann(n); this.re = new Float64Array(n); this.im = new Float64Array(n); this.son = new Float64Array(n / 2 + 1); this.toplam = new Float64Array(n / 2 + 1); }
  ekle(bas: number): Float64Array {
    const k = kanallariOku(this.w, bas, this.n), { re, im, p, n, son } = this, x = k[0]!, y = k[1], c = 1 / (n * n * 0.375 * k.length);
    for (let i = 0; i < n; i++) { re[i] = x[i]! * p[i]!; im[i] = y ? y[i]! * p[i]! : 0; }
    this.f.isle(re, im);
    for (let i = 0; i <= n / 2; i++) { const j = (n - i) % n; son[i] = (re[i]! ** 2 + im[i]! ** 2 + re[j]! ** 2 + im[j]! ** 2) * c; this.toplam[i] = this.toplam[i]! + son[i]!; }
    this.sayi++;
    return son;
  }
  private topla(p: Float64Array, a: number, b: number): number { let s = 0; for (let i = Math.round(a / this.adimHz); i < Math.min(this.n / 2, Math.round(b / this.adimHz)); i++) s += p[i]!; return s; }
  bant(a: number, b: number): number { return this.topla(this.toplam, a, b) / Math.max(1, this.sayi); }
  sonBant(a: number, b: number): number { return this.topla(this.son, a, b); }
}

export const OKTAVLAR = [125, 250, 500, 1000, 2000, 4000, 8000] as const;
export const kareBoyu = (oran: number): number => oran >= 80000 ? 4096 : 2048;
const EN_COK_KARE = 1500, DILIM_HZ = 500, NEFES = 64, S_BANDI = [5000, 10000] as const, SES_BANDI = [80, 4000] as const, KONUSMA_BANDI = [80, 16000] as const;
const ornekle = (l: readonly number[], enCok: number): number[] => l.length <= enCok ? [...l] : Array.from({ length: enCok }, (_, i) => l[Math.floor(i * l.length / enCok)]!);
export interface RenkOlcumu { duzey: number[]; fark: number[]; bantHz: number; sTepeDb: number | null; sBaskin: number }
export async function renkOlc(w: WavDosya, hepsi: readonly number[], guclu: readonly number[], sessiz: readonly number[], iptal: AbortSignal): Promise<RenkOlcumu> {
  const { oran } = w.bilgi, n = kareBoyu(oran), s: number[] = [];
  let baskin = 0, guc = 0;
  const gez = async (l: readonly number[], her: (g: GucTayfi) => void = () => {}): Promise<GucTayfi> => {
    const g = new GucTayfi(w, n);
    for (const [i, sn] of ornekle(l, EN_COK_KARE).entries()) { if (i % NEFES === 0) await iptalBak(iptal); g.ekle(Math.round(sn * oran) - n / 2); her(g); }
    return g;
  };
  await gez(hepsi, g => { const b = g.sonBant(...S_BANDI); s.push(guctenDb(b)); guc += g.sonBant(...KONUSMA_BANDI); if (b > g.sonBant(...SES_BANDI)) baskin++; });
  const a = await gez(guclu), b = await gez(sessiz), oktav = (g: GucTayfi): number[] => OKTAVLAR.map(f => guctenDb(g.bant(f / Math.SQRT2, f * Math.SQRT2))), x = oktav(a), y = oktav(b), toplam = guctenDb(x.reduce((q, v) => q + 10 ** (v / 10), 0));
  let bantHz = 0;
  if (a.sayi) for (let f = 0; f + DILIM_HZ <= oran / 2; f += DILIM_HZ) { const v = guctenDb(a.bant(f, f + DILIM_HZ)); if (v > guctenDb(b.bant(f, f + DILIM_HZ)) + 3 && v > toplam - BANT_ALT) bantHz = f + DILIM_HZ; }
  return { duzey: a.sayi ? x.map(v => yuvarla(v - toplam)) : [], fark: a.sayi ? x.map((v, i) => yuvarla(b.sayi ? v - y[i]! : 60)) : [], bantHz, sTepeDb: s.length ? yuzdelik(s, 0.98) - guctenDb(guc / s.length) : null, sBaskin: s.length ? baskin / s.length : 0 };
}
const BANT_ALT = 100, yuvarla = (v: number): number => Math.round(v * 100) / 100;
