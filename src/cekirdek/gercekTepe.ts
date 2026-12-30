const TAP = 24, YARI = TAP / 2, FAZ = 4, PARCA = 64, BETA = 7;

function bessel(x: number): number { let t = 1, s = 1; for (let k = 1; k < 40; k++) { t *= (x / 2 / k) ** 2; s += t; } return s; }
const SUZGEC = Array.from({ length: FAZ - 1 }, (_, i) => {
  const kay = (i + 1) / FAZ, h = Float64Array.from({ length: TAP }, (_x, n) => { const t = n - YARI + 1 - kay, w = t / YARI; return Math.abs(w) >= 1 ? 0 : Math.sin(Math.PI * t) / (Math.PI * t) * bessel(BETA * Math.sqrt(1 - w * w)) / bessel(BETA); }), top = h.reduce((a, b) => a + b, 0);
  return h.map(x => x / top);
});
const EN_COK_KAT = Math.max(...SUZGEC.map(h => h.reduce((a, b) => a + Math.abs(b), 0)));

export class GercekTepe {
  private kanal: number; private son: Float32Array[]; private enCok = 0; private x = new Float32Array(0);
  constructor(kanal: number) { this.kanal = kanal; this.son = Array.from({ length: kanal }, () => new Float32Array(TAP - 1)); }
  get tepe(): number { return this.enCok; }

  ekle(v: Float32Array): void {
    const c = this.kanal, kare = v.length / c, boy = kare + TAP - 1;
    if (this.x.length < boy) this.x = new Float32Array(boy);
    const x = this.x, [h1, h2, h3] = SUZGEC as [Float64Array, Float64Array, Float64Array];
    for (let k = 0; k < c; k++) {
      x.set(this.son[k]!);
      for (let i = 0, q = k; i < kare; i++, q += c) x[TAP - 1 + i] = v[q]!;
      let en = this.enCok;
      for (let i = 0; i < kare; i += PARCA) {
        const b = Math.min(kare, i + PARCA);
        let t = 0;
        for (let j = i; j < b + TAP - 1; j++) { const a = Math.abs(x[j]!); if (a > t) t = a; }
        if (t > en) en = t;
        if (t * EN_COK_KAT <= en) continue;
        for (let j = i; j < b; j++) {
          let s1 = 0, s2 = 0, s3 = 0;
          for (let n = 0; n < TAP; n++) { const y = x[j + n]!; s1 += h1[n]! * y; s2 += h2[n]! * y; s3 += h3[n]! * y; }
          en = Math.max(en, Math.abs(s1), Math.abs(s2), Math.abs(s3));
        }
      }
      this.enCok = en;
      this.son[k]!.set(x.subarray(boy - TAP + 1, boy));
    }
  }
  bitir(): number { this.ekle(new Float32Array((TAP - 1) * this.kanal)); return this.enCok; }
}
