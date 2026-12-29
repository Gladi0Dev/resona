import type { MiksGoruntusu } from '../ortak/sozlesme.ts';
import { karistir, type KaynakOku } from './karistir.ts';

let ara = new Float32Array(0);
const araAl = (n: number): Float32Array => { if (ara.length < n) ara = new Float32Array(n); return ara.subarray(0, n); };

export const sarmaAraligi = (konum: number, hiz: number, kare: number): [number, number] => hiz > 0 ? [konum, konum + kare * hiz] : [konum + kare * hiz, konum];

export function sarmaKat(g: MiksGoruntusu, konum: number, hiz: number, kare: number, oku: KaynakOku, cikis: Float32Array, olcer?: Float32Array): void {
  const [bas, son] = sarmaAraligi(konum, hiz, kare), h = Math.abs(hiz), n = son - bas, t = araAl(n * 2);
  karistir(g, bas, n, oku, t, olcer);
  for (let i = 0; i < kare; i++) {
    const a = (hiz > 0 ? i : kare - 1 - i) * h;
    let l = 0, r = 0;
    for (let j = 0; j < h; j++) { l += t[2 * (a + j)]!; r += t[2 * (a + j) + 1]!; }
    cikis[2 * i] = l / h; cikis[2 * i + 1] = r / h;
  }
}

const EN_COK_HIZ = 8, ATLA_SN = 1, PAY_SN = 0.05, BASLA_SN = 0.03, DURGUN_SN = 0.06, YAKLASMA_SN = 0.1;
export interface TaramaAdimi { p0: number; h0: number; h1: number; g0: number; g1: number }

export class Tarama {
  bas: number; hedef: number;
  private hiz = 0; private guc = 0; private durgun = 0; private yuruyor = false;
  private oran: number;
  constructor(konum: number, once: number, oran: number) { this.oran = oran; this.hedef = konum; this.bas = Math.abs(konum - once) <= oran * ATLA_SN ? once : konum; }
  git(konum: number): void { if (konum !== this.hedef) { this.hedef = konum; this.durgun = 0; } }

  adim(kare: number): TaramaAdimi | null {
    const { oran } = this, uzak = this.hedef - this.bas, b = Math.abs(uzak);
    this.durgun += kare;
    if (b > oran * ATLA_SN && this.guc === 0) { this.bas = this.hedef - Math.sign(uzak) * oran * PAY_SN; this.hiz = Math.sign(uzak); this.yuruyor = true; }
    const d = this.hedef - this.bas, u = Math.abs(d);
    if (!this.yuruyor && u > 0 && (u >= oran * BASLA_SN || this.durgun >= oran * DURGUN_SN)) this.yuruyor = true;
    if (!this.yuruyor) return null;
    const atlar = u > oran * ATLA_SN, varir = u <= kare, h1 = atlar ? this.hiz : Math.sign(d) * Math.min(EN_COK_HIZ, Math.max(1, u / (oran * YAKLASMA_SN))), h0 = this.guc === 0 || Math.sign(this.hiz) !== Math.sign(h1) ? h1 : this.hiz;
    const a: TaramaAdimi = { p0: this.bas, h0, h1, g0: this.guc, g1: atlar || varir ? 0 : 1 };
    this.bas += (h0 + h1) / 2 * kare;
    if (varir) { this.bas = this.hedef; this.yuruyor = false; }
    this.hiz = h1; this.guc = a.g1;
    return a;
  }
}

export function taramaAraligi(a: TaramaAdimi, kare: number): [number, number] {
  const son = a.p0 + (a.h0 + a.h1) / 2 * kare, pay = Math.ceil(Math.max(Math.abs(a.h0), Math.abs(a.h1))) + 2;
  return [Math.floor(Math.min(a.p0, son)) - pay, Math.ceil(Math.max(a.p0, son)) + pay];
}
export function taramaKat(g: MiksGoruntusu, a: TaramaAdimi, kare: number, oku: KaynakOku, cikis: Float32Array): void {
  const [bas, son] = taramaAraligi(a, kare), t = araAl((son - bas) * 2), gecis = Math.min(kare, 256);
  karistir(g, bas, son - bas, oku, t);
  for (let i = 0; i < kare; i++) {
    const p = a.p0 + a.h0 * i + (a.h1 - a.h0) * i * i / (2 * kare) - bas, h = Math.abs(a.h0 + (a.h1 - a.h0) * i / kare), m = Math.max(1, Math.round(h));
    const w = !a.g0 && !a.g1 ? Math.min(1, (i + 0.5) / 128, (kare - i - 0.5) / 128) : a.g1 === a.g0 ? a.g1 : a.g1 > a.g0 ? Math.min(1, (i + 0.5) / gecis) : Math.max(0, Math.min(1, (kare - i - 0.5) / gecis));
    let l = 0, r = 0;
    for (let j = 0; j < m; j++) {
      const x = p + j - (m - 1) / 2, k = Math.floor(x), f = x - k;
      l += t[2 * k]! * (1 - f) + t[2 * k + 2]! * f; r += t[2 * k + 1]! * (1 - f) + t[2 * k + 3]! * f;
    }
    cikis[2 * i] = l / m * w; cikis[2 * i + 1] = r / m * w;
  }
}
