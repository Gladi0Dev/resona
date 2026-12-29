/**********************************************************************

Audacity: A Digital Audio Editor

EBUR128.cpp

Max Maisel

***********************************************************************/
/* Modified for Resona, 2026-12-29: ported to TypeScript, block energies kept instead of a histogram, stereo only */

const GERCEK_SIFIR = -0.691, MUTLAK_DB = -70, GORELI_DB = -10;

function agirlik(oran: number): number[] {
  let f0 = 1681.974450955533, Q = 0.7071752369554196, K = Math.tan(Math.PI * f0 / oran);
  const Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** 0.4996667741545416, a0 = 1 + K / Q + K * K;
  const on = [(Vh + Vb * K / Q + K * K) / a0, 2 * (K * K - Vh) / a0, (Vh - Vb * K / Q + K * K) / a0, 2 * (K * K - 1) / a0, (1 - K / Q + K * K) / a0];
  f0 = 38.13547087602444; Q = 0.5003270373238773; K = Math.tan(Math.PI * f0 / oran);
  const b0 = 1 + K / Q + K * K;
  return [...on, 2 * (K * K - 1) / b0, (1 - K / Q + K * K) / b0];
}

export class Yukseklik {
  private k: number[]; private adim: number; private s = new Float64Array(8);
  private toplam = 0; private dolu = 0; private adimlar: number[] = [];

  constructor(oran: number) { this.k = agirlik(oran); this.adim = Math.ceil(oran / 10); }

  ekle(v: Float32Array, kanal: number): void {
    const [b0, b1, b2, a1, a2, c1, c2] = this.k as [number, number, number, number, number, number, number], { s, adim } = this, kare = v.length / kanal;
    for (let i = 0; i < kare;) {
      const n = Math.min(kare - i, adim - this.dolu);
      for (let k = 0; k < Math.min(kanal, 2); k++) {
        let p1 = s[4 * k]!, p2 = s[4 * k + 1]!, q1 = s[4 * k + 2]!, q2 = s[4 * k + 3]!, e = 0;
        for (let j = 0, y = i * kanal + k; j < n; j++, y += kanal) {
          const x = v[y]!, u = b0 * x + p1;
          p1 = b1 * x - a1 * u + p2; p2 = b2 * x - a2 * u;
          const w = u + q1;
          q1 = -2 * u - c1 * w + q2; q2 = u - c2 * w;
          e += w * w;
        }
        s[4 * k] = Math.abs(p1) < 1e-30 ? 0 : p1; s[4 * k + 1] = Math.abs(p2) < 1e-30 ? 0 : p2; s[4 * k + 2] = Math.abs(q1) < 1e-30 ? 0 : q1; s[4 * k + 3] = Math.abs(q2) < 1e-30 ? 0 : q2;
        this.toplam += kanal === 1 ? 2 * e : e;
      }
      i += n; this.dolu += n;
      if (this.dolu === adim) { this.adimlar.push(this.toplam); this.toplam = 0; this.dolu = 0; }
    }
  }

  get lufs(): number | null {
    const l: number[] = [], esik = (db: number): number => 10 ** ((db - GERCEK_SIFIR) / 10), ort = (x: number[]): number => x.reduce((a, b) => a + b, 0) / x.length;
    for (let i = 3; i < this.adimlar.length; i++) l.push((this.adimlar[i]! + this.adimlar[i - 1]! + this.adimlar[i - 2]! + this.adimlar[i - 3]!) / (4 * this.adim));
    const a = l.filter(x => x > esik(MUTLAK_DB));
    if (!a.length) return null;
    const g = ort(a) * 10 ** (GORELI_DB / 10), z = ort(a.filter(x => x > g));
    return Math.round((GERCEK_SIFIR + 10 * Math.log10(z)) * 100) / 100;
  }
}
