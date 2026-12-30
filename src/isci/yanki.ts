import type { Akis, Kanallar } from './akis.ts';
import { ADIM_SN, yuzdelik } from './patlama.ts';
import { guctenDb } from './suzgec.ts';
import { Fft, hann } from './tayf.ts';

const TEPE_FARKI = 28, UZUN_INIS = 25, KISA_INIS = 15, ATLA = 5, EN_UZUN = 400, EN_COK = 400;
export function sonumler(zarf: Float32Array, kisa = false): number[] {
  const n = zarf.length, m = new Float32Array(n), l: number[] = [], INIS = kisa ? KISA_INIS : UZUN_INIS;
  for (let i = 0; i < n; i++) { let s = 0, c = 0; for (let j = Math.max(0, i - 2); j <= Math.min(n - 1, i + 2); j++) { s += zarf[j]!; c++; } m[i] = guctenDb(s / c); }
  const taban = yuzdelik(m.filter(v => v > -140), 0.08);
  for (let i = 4; i < n - 10; i++) {
    let tepe = m[i]! >= taban + TEPE_FARKI;
    for (let j = i - 4; tepe && j <= i + 4; j++) tepe = m[j]! <= m[i]!;
    if (!tepe) continue;
    let j = i, alt = m[i]!;
    while (j < n - 1 && m[j + 1]! < alt + 1.5 && j - i < EN_UZUN && m[i]! - m[j]! < INIS) { j++; alt = Math.min(alt, m[j]!); }
    if (m[i]! - m[j]! < INIS) continue;
    let b = i;
    while (m[i]! - m[b]! < ATLA) b++;
    const c = j - b + 1;
    if (c < 4) continue;
    let x = 0, y = 0, xx = 0, xy = 0;
    for (let q = 0; q < c; q++) { const v = m[b + q]!; x += q; y += v; xx += q * q; xy += q * v; }
    const e = (c * xy - x * y) / (c * xx - x * x);
    if (e < 0) l.push(Math.round(-60 / e * ADIM_SN * 1000) / 1000);
    i = j;
  }
  return l.length <= EN_COK ? l : l.filter((_, i) => i % Math.ceil(l.length / EN_COK) === 0);
}

const ONCEKI_SN = 0.05, YUMUSAK_SN = 0.02, TOPLU = 32;
export async function* yankiAzalt(a: Akis, o: { oran: number; kanal: number; kare: number }, sonum: number, kat: number, enCok: number, kazanc = 1): AsyncGenerator<Kanallar> {
  const N = o.oran >= 160000 ? 4096 : o.oran >= 80000 ? 2048 : 1024, H = N / 4, f = new Fft(N), w = hann(N), T = Math.round(ONCEKI_SN * o.oran / H), R = N / 2 + 1, taban = 10 ** (-enCok / 20);
  const c = kat * Math.exp(-6 * Math.LN10 / sonum * T * H / o.oran), q = Math.exp(-H / o.oran / YUMUSAK_SN), gecmis = Array.from({ length: T + 1 }, () => new Float64Array(R)), re = new Float64Array(N), im = new Float64Array(N), g = new Float64Array(R), y = new Float64Array(R);
  const giris = Array.from({ length: o.kanal }, () => new Float64Array(N)), toplam = Array.from({ length: o.kanal }, () => new Float64Array(N));
  let kareNo = 0, dolu = N - H, cikan = -(N - H), biriken: Kanallar = [], sayac = 0;
  const bosalt = (): Kanallar | null => { if (!sayac) return null; const x = biriken.map(z => z.subarray(0, sayac)); biriken = []; sayac = 0; return x; };
  const kare = (): void => {
    re.set(giris[0]!); if (o.kanal > 1) im.set(giris[1]!); else im.fill(0);
    for (let i = 0; i < N; i++) { re[i] = re[i]! * w[i]!; im[i] = im[i]! * w[i]!; }
    f.isle(re, im);
    const simdi = gecmis[kareNo % (T + 1)]!, once = gecmis[(kareNo + T) % (T + 1)]!, eski = gecmis[(kareNo + 1) % (T + 1)]!;
    for (let k = 0; k < R; k++) {
      const j = (N - k) % N, p = (re[k]! ** 2 + im[k]! ** 2 + re[j]! ** 2 + im[j]! ** 2) / 2, gec = kareNo >= T ? c * eski[k]! : 0, s = q * (kareNo ? once[k]! : 0) + (1 - q) * p;
      y[k] = s; g[k] = Math.max(taban, 1 - Math.sqrt(gec / (s + 1e-30)));
    }
    simdi.set(y);
    for (let k = 0; k < R; k++) { const v = (g[Math.max(0, k - 1)]! * (k ? 1 : 0) + g[k]! + g[Math.min(R - 1, k + 1)]! * (k < R - 1 ? 1 : 0)) / (k && k < R - 1 ? 3 : 2), j = (N - k) % N; re[k] = re[k]! * v; im[k] = -im[k]! * v; if (j !== k) { re[j] = re[j]! * v; im[j] = -im[j]! * v; } }
    f.isle(re, im);
    for (let i = 0; i < N; i++) { const v = w[i]! * kazanc / (1.5 * N); toplam[0]![i] = toplam[0]![i]! + re[i]! * v; if (o.kanal > 1) toplam[1]![i] = toplam[1]![i]! - im[i]! * v; }
    kareNo++;
    if (cikan >= 0) {
      const n = Math.min(H, o.kare - cikan);
      if (n > 0) { if (!biriken.length) biriken = toplam.map(() => new Float32Array(H * TOPLU)); toplam.forEach((z, i) => { for (let k = 0; k < n; k++) biriken[i]![sayac + k] = z[k]!; }); sayac += n; }
    }
    cikan += H;
    for (const z of [...giris, ...toplam]) z.copyWithin(0, H);
    for (const z of toplam) z.fill(0, N - H);
    dolu = N - H;
  };
  for await (const x of a) for (let i = 0, n = x[0]!.length; i < n;) {
    const m = Math.min(n - i, N - dolu);
    x.forEach((z, k) => { giris[k]!.set(z.subarray(i, i + m), dolu); });
    dolu += m; i += m;
    if (dolu === N) { kare(); if (sayac >= H * TOPLU) yield bosalt()!; }
  }
  while (cikan < o.kare) { for (const z of giris) z.fill(0, dolu); dolu = N; kare(); if (sayac >= H * TOPLU) yield bosalt()!; }
  const son = bosalt();
  if (son) yield son;
}
