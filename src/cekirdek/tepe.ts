export const HUCRE = 256;
const KAT = 256, SIHIR = 0x31504554;

export interface TepePiramidi { kanal: number; kare: number; ince: Float32Array; kaba: Float32Array }
export type HamOku = (kanal: number, bas: number, son: number) => Float32Array | null;

export class TepeUretici {
  readonly kanal: number;
  private kare = 0;
  private ince: Float32Array;
  constructor(kanal: number, beklenenKare = 0) { this.kanal = kanal; this.ince = new Float32Array(Math.min(4096, Math.ceil(beklenenKare / HUCRE) + 1) * kanal * 2); }

  ekle(x: Float32Array): void {
    const c = this.kanal, n = Math.floor(x.length / c), gerek = Math.ceil((this.kare + n) / HUCRE) * c * 2;
    if (gerek > this.ince.length) { const y = new Float32Array(Math.max(gerek, this.ince.length * 2)); y.set(this.ince); this.ince = y; }
    for (let i = 0; i < n;) {
      const hucre = Math.floor(this.kare / HUCRE), ic = this.kare % HUCRE, m = Math.min(HUCRE - ic, n - i);
      for (let k = 0; k < c; k++) {
        const y = (hucre * c + k) * 2;
        let alt = ic ? this.ince[y]! : Infinity, ust = ic ? this.ince[y + 1]! : -Infinity;
        for (let j = i, q = i * c + k; j < i + m; j++, q += c) { const v = x[q]!; if (v < alt) alt = v; if (v > ust) ust = v; }
        this.ince[y] = alt; this.ince[y + 1] = ust;
      }
      i += m; this.kare += m;
    }
  }
  bitir(): TepePiramidi {
    const c = this.kanal, hucre = Math.ceil(this.kare / HUCRE), ince = this.ince.slice(0, hucre * c * 2);
    return { kanal: c, kare: this.kare, ince, kaba: kabaKur(ince, c, hucre) };
  }
}
function kabaKur(ince: Float32Array, c: number, hucre: number): Float32Array {
  const kaba = new Float32Array(Math.ceil(hucre / KAT) * c * 2);
  for (let k = 0; k < kaba.length; k += 2) { kaba[k] = Infinity; kaba[k + 1] = -Infinity; }
  for (let h = 0; h < hucre; h++) for (let k = 0; k < c; k++) {
    const y = (h * c + k) * 2, u = (Math.floor(h / KAT) * c + k) * 2;
    if (ince[y]! < kaba[u]!) kaba[u] = ince[y]!;
    if (ince[y + 1]! > kaba[u + 1]!) kaba[u + 1] = ince[y + 1]!;
  }
  return kaba;
}

export function tepeSorgu(t: TepePiramidi, kanal: number, bas: number, son: number, sutun: number, ham?: HamOku): Float32Array {
  const c = new Float32Array(Math.max(0, sutun) * 2);
  if (!(son > bas) || kanal < 0 || kanal >= t.kanal) return c;
  const adim = (son - bas) / sutun;
  const ilkKare = Math.max(0, Math.floor(bas)), sonKare = Math.min(t.kare, Math.ceil(son));
  const hepsi = ham && adim < HUCRE * 2 && sonKare > ilkKare ? ham(kanal, ilkKare, sonKare) : null;
  let alt = 0, ust = 0;
  const hucreler = (v: Float32Array, a: number, b: number): void => { for (let h = a, y = (a * t.kanal + kanal) * 2; h < b; h++, y += t.kanal * 2) { if (v[y]! < alt) alt = v[y]!; if (v[y + 1]! > ust) ust = v[y + 1]!; } };
  const ornekler = (x: Float32Array, a: number, b: number): void => { for (let i = a; i < b; i++) { const v = x[i]!; if (v < alt) alt = v; if (v > ust) ust = v; } };
  const kenar = (a: number, b: number): void => {
    if (a >= b) return;
    const x = ham?.(kanal, a, b);
    if (x) ornekler(x, 0, b - a); else hucreler(t.ince, Math.floor(a / HUCRE), Math.ceil(b / HUCRE));
  };
  for (let s = 0; s < sutun; s++) {
    let a = Math.floor(bas + s * adim), b = Math.max(a + 1, Math.floor(bas + (s + 1) * adim));
    a = Math.max(0, a); b = Math.min(t.kare, b);
    if (a >= b) continue;
    alt = Infinity; ust = -Infinity;
    if (hepsi) ornekler(hepsi, a - ilkKare, b - ilkKare);
    else {
      const i0 = Math.ceil(a / HUCRE), i1 = b === t.kare ? Math.ceil(b / HUCRE) : Math.floor(b / HUCRE);
      if (i0 >= i1) kenar(a, b);
      else {
        kenar(a, i0 * HUCRE); kenar(Math.min(b, i1 * HUCRE), b);
        const k0 = Math.ceil(i0 / KAT), k1 = Math.floor(i1 / KAT);
        if (k0 < k1) { hucreler(t.ince, i0, k0 * KAT); hucreler(t.kaba, k0, k1); hucreler(t.ince, k1 * KAT, i1); } else hucreler(t.ince, i0, i1);
      }
    }
    c[s * 2] = alt; c[s * 2 + 1] = ust;
  }
  return c;
}

export function tepeYaz(t: TepePiramidi): Uint8Array {
  const b = new Uint8Array(16 + t.ince.byteLength);
  new Uint32Array(b.buffer, 0, 4).set([SIHIR, t.kanal, t.kare % 2 ** 32, Math.floor(t.kare / 2 ** 32)]);
  new Float32Array(b.buffer, 16).set(t.ince);
  return b;
}
export function tepeOku(b: Uint8Array): TepePiramidi | null {
  if (b.length < 16 || b.length % 4) return null;
  const k = b.slice(), [s, kanal, alt, ust] = new Uint32Array(k.buffer, 0, 4) as unknown as [number, number, number, number], kare = ust * 2 ** 32 + alt;
  if (s !== SIHIR || kanal < 1 || kanal > 64 || !Number.isSafeInteger(kare)) return null;
  const hucre = Math.ceil(kare / HUCRE), ince = new Float32Array(k.buffer, 16);
  return ince.length === hucre * kanal * 2 ? { kanal, kare, ince, kaba: kabaKur(ince, kanal, hucre) } : null;
}
