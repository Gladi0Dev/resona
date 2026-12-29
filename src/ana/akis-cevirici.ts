import { ornekleyici, type Ornekleyici } from '../motor/ornekleyici.ts';

export class AkisCevirici {
  private o: Ornekleyici | null; private kanal: number;
  private tampon: Float32Array; private dolu = 0;
  private tBas: number;
  private giren = 0; private cikan = 0;
  constructor(kanal: number, kaynak: number, hedef: number) {
    this.kanal = kanal; this.o = kaynak === hedef ? null : ornekleyici(kaynak, hedef);
    this.tBas = this.o ? -(this.o.yari - 1) : 0;
    this.dolu = -this.tBas;
    this.tampon = new Float32Array(Math.max(1, this.dolu) * kanal);
  }
  ekle(v: Float32Array): Float32Array {
    if (!this.o) return v;
    this.giren += v.length / this.kanal;
    this.koy(v);
    return this.uret(Infinity);
  }
  son(): Float32Array {
    const o = this.o;
    if (!o || !this.giren) return new Float32Array(0);
    this.koy(new Float32Array(2 * o.yari * this.kanal));
    return this.uret(Math.ceil(this.giren * o.payda / o.pay));
  }
  private koy(v: Float32Array): void {
    const n = this.dolu * this.kanal;
    if (this.tampon.length < n + v.length) { const y = new Float32Array(Math.max(n + v.length, this.tampon.length * 2)); y.set(this.tampon.subarray(0, n)); this.tampon = y; }
    this.tampon.set(v, n); this.dolu += v.length / this.kanal;
  }
  private uret(enCok: number): Float32Array {
    const o = this.o!, k = this.kanal, sonK = this.tBas + this.dolu - 1;
    const son = Math.min(enCok, Math.max(this.cikan, Math.ceil((sonK - o.yari + 1) * o.payda / o.pay))), n = son - this.cikan;
    if (n <= 0) return new Float32Array(0);
    const c = new Float32Array(n * k), p = this.cikan * o.pay, i = Math.floor(p / o.payda);
    o.cevir(this.tampon.subarray((i - o.yari + 1 - this.tBas) * k), k, p - i * o.payda, n, c);
    this.cikan = son;
    const at = Math.floor(this.cikan * o.pay / o.payda) - o.yari + 1 - this.tBas;
    if (at > 0) { this.tampon.copyWithin(0, at * k, this.dolu * k); this.dolu -= at; this.tBas += at; }
    return c;
  }
}
