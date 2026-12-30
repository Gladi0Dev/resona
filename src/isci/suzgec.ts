export type Katsayi = readonly [number, number, number, number, number];
export const guctenDb = (p: number): number => p > 1e-20 ? 10 * Math.log10(p) : -200;

function ikinciDerece(yuksek: boolean, f: number, oran: number, q: number): Katsayi {
  const w = 2 * Math.PI * Math.min(f, oran * 0.49) / oran, c = Math.cos(w), a = Math.sin(w) / (2 * q), n = 1 + a, b = (yuksek ? 1 + c : 1 - c) / 2 / n;
  return [b, yuksek ? -2 * b : 2 * b, b, -2 * c / n, (1 - a) / n];
}
const DORT = [0.5412, 1.3066];
export const altKes = (f: number, oran: number, dort = true): Katsayi[] => (dort ? DORT : [Math.SQRT1_2]).map(q => ikinciDerece(true, f, oran, q));
export const ustKes = (f: number, oran: number, dort = true): Katsayi[] => (dort ? DORT : [Math.SQRT1_2]).map(q => ikinciDerece(false, f, oran, q));
export function bantGecir(f: number, oran: number, q: number): Katsayi {
  const w = 2 * Math.PI * Math.min(f, oran * 0.49) / oran, a = Math.sin(w) / (2 * q), n = 1 + a;
  return [a / n, 0, -a / n, -2 * Math.cos(w) / n, (1 - a) / n];
}
export function kAgirlik(oran: number): Katsayi[] {
  const K1 = Math.tan(Math.PI * 1681.974450955533 / oran), Q1 = 0.7071752369554196, V = 10 ** (3.999843853973347 / 20), B = V ** 0.4996667741545416, a = 1 + K1 / Q1 + K1 * K1;
  const K2 = Math.tan(Math.PI * 38.13547087602444 / oran), Q2 = 0.5003270373238773, c = 1 + K2 / Q2 + K2 * K2;
  return [[(V + B * K1 / Q1 + K1 * K1) / a, 2 * (K1 * K1 - V) / a, (V - B * K1 / Q1 + K1 * K1) / a, 2 * (K1 * K1 - 1) / a, (1 - K1 / Q1 + K1 * K1) / a], [1, -2, 1, 2 * (K2 * K2 - 1) / c, (1 - K2 / Q2 + K2 * K2) / c]];
}

export class Suzgec {
  private k: Katsayi[]; private d: Float64Array;
  constructor(k: Katsayi[]) { this.k = k; this.d = new Float64Array(k.length * 2); }
  isle(g: Float32Array | Float64Array, c: Float64Array, n = g.length): Float64Array {
    let x: Float32Array | Float64Array = g;
    this.k.forEach(([b0, b1, b2, a1, a2], j) => {
      let s1 = this.d[j * 2]!, s2 = this.d[j * 2 + 1]!;
      for (let i = 0; i < n; i++) { const v = x[i]!, o = b0 * v + s1; s1 = b1 * v - a1 * o + s2; s2 = b2 * v - a2 * o; c[i] = o; }
      this.d[j * 2] = Math.abs(s1) < 1e-30 ? 0 : s1; this.d[j * 2 + 1] = Math.abs(s2) < 1e-30 ? 0 : s2;
      x = c;
    });
    return c;
  }
}

export class Birikim {
  readonly adim: number; private l: Float32Array; private n = 0; private s = 0; private dolu = 0;
  constructor(adim: number, kare: number) { this.adim = adim; this.l = new Float32Array(Math.max(1, Math.ceil(kare / adim))); }
  ekle(x: Float64Array, n: number, sonKanal: boolean, kanal: number, gecici: Float64Array): void {
    for (let i = 0; i < n; i++) gecici[i] = (kanal ? gecici[i]! : 0) + x[i]! * x[i]!;
    if (!sonKanal) return;
    const b = 1 / (kanal + 1);
    for (let i = 0; i < n; i++) { this.s += gecici[i]! * b; if (++this.dolu === this.adim) { this.l[this.n++] = this.s / this.adim; this.s = 0; this.dolu = 0; } }
  }
  bitir(): Float32Array { if (this.dolu * 2 >= this.adim) { this.l[this.n++] = this.s / this.dolu; this.dolu = 0; } return this.l.subarray(0, this.n); }
}
