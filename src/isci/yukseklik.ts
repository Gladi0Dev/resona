import { guctenDb, kAgirlik, Suzgec } from './suzgec.ts';

export const DILIM_DB = 0.1, DILIM_ALT = -70, DILIM_SAYISI = 1000;
const KAYDIR = -0.691, CIFT_MONO = 2;

export class YukseklikOlcer {
  private oran: number; private kanal: number; private s: Suzgec[]; private adim: number; private ara = new Float64Array(0); private guc = new Float64Array(0);
  private dolu = 0; private toplam = 0; private son: number[] = []; private bloklar: number[] = []; private kare = 0; private hepsi = 0;
  tepe = 0;
  constructor(oran: number, kanal: number) { this.oran = oran; this.kanal = kanal; this.s = Array.from({ length: kanal }, () => new Suzgec(kAgirlik(oran))); this.adim = Math.round(oran / 10); }
  ekle(k: readonly Float32Array[]): void {
    const n = k[0]!.length, carpan = this.kanal === 1 ? CIFT_MONO : 1;
    if (this.ara.length < n) { this.ara = new Float64Array(n); this.guc = new Float64Array(n); }
    this.guc.fill(0, 0, n);
    k.forEach((x, c) => {
      const y = this.s[c]!.isle(x, this.ara, n);
      for (let i = 0; i < n; i++) { this.guc[i] = this.guc[i]! + y[i]! * y[i]! * carpan; const a = Math.abs(x[i]!); if (a > this.tepe) this.tepe = a; }
    });
    this.kare += n;
    for (let i = 0; i < n; i++) {
      this.toplam += this.guc[i]!;
      if (++this.dolu < this.adim) continue;
      this.son.push(this.toplam / this.adim); this.hepsi += this.toplam; this.toplam = 0; this.dolu = 0;
      if (this.son.length > 4) this.son.shift();
      if (this.son.length === 4) this.bloklar.push((this.son[0]! + this.son[1]! + this.son[2]! + this.son[3]!) / 4);
    }
  }
  private get l(): number[] { return this.bloklar.length || !this.kare ? this.bloklar : [(this.hepsi + this.toplam) / this.kare]; }
  get lufs(): number | null {
    let g = this.l.filter(p => KAYDIR + guctenDb(p) > -70);
    if (!g.length) return null;
    const ort = (x: number[]): number => guctenDb(x.reduce((a, v) => a + v, 0) / x.length), m = ort(g);
    g = g.filter(p => guctenDb(p) > m - 10);
    return KAYDIR + ort(g);
  }
  get tepeDb(): number | null { return this.tepe > 0 ? 20 * Math.log10(this.tepe) : null; }
  get dagilim(): [number, number][] {
    const m = new Map<number, number>();
    for (const p of this.l) { const d = KAYDIR + guctenDb(p); if (d > DILIM_ALT) { const i = Math.min(DILIM_SAYISI, Math.floor((d - DILIM_ALT) / DILIM_DB)); m.set(i, (m.get(i) ?? 0) + 1); } }
    return [...m].sort((a, b) => a[0] - b[0]);
  }
}
