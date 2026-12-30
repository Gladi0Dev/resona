export interface KonusmaAyari { oran?: number; f0?: number; duzey?: number; gurultu?: number; patlama?: number[]; tohum?: number; otme?: { hz: number; genlik: number }; s?: number; renk?: (hz: number) => number }
const RENK = [[60, -6.5], [125, -6.5], [250, -7.3], [500, -4.8], [1000, -11.1], [2000, -14.4], [4000, -18.8], [8000, -21.9], [16000, -30]] as const, TABLO = 8192, UST = 10000;
export const rastgele = (tohum: number): (() => number) => { let s = tohum; return () => (s = s * 48271 % 2147483647) / 2147483647 - 0.5; };
const oktavDb = (hz: number): number => { const i = Math.max(1, RENK.findIndex(x => x[0] >= hz)), [a, x] = RENK[i - 1]!, [b, y] = RENK[i]!; return x + (y - x) * Math.log(hz / a) / Math.log(b / a); };
function dalga(f0: number, oran: number, renk: (hz: number) => number): Float32Array {
  const t = new Float32Array(TABLO + 1);
  let guc = 0;
  for (let h = 1; h * f0 * 1.05 < Math.min(UST, oran / 2); h++) {
    const hz = h * f0, a = Math.sqrt(10 ** ((oktavDb(hz) + renk(hz)) / 10) / Math.max(1, Math.SQRT1_2 * h));
    guc += a * a / 2;
    for (let i = 0; i <= TABLO; i++) t[i]! += a * Math.sin(2 * Math.PI * (h * i / TABLO + h * h * 0.13));
  }
  return t.map(v => v * 0.86 / Math.sqrt(guc));
}
export function konusma(sn: number, { oran = 48000, f0 = 130, duzey = 0.12, gurultu = 0, patlama = [], tohum = 5, otme, s = 0, renk = () => 0 }: KonusmaAyari = {}): Float32Array {
  const n = Math.round(sn * oran), x = new Float32Array(n), t = dalga(f0, oran, renk), rast = rastgele(tohum), k = Math.exp(-2 * Math.PI * 5000 / oran), u = Math.exp(-2 * Math.PI * 9000 / oran);
  let b = 0, faz = 0, tiz = 0, on = 0, alt = 0;
  for (let i = 0; i < n; i++) {
    const sure = i / oran, d = sure % 2.4, acik = d < 1.7 ? Math.abs(Math.sin(Math.PI * d / 0.17 / 2)) ** 0.7 : 0;
    faz = (faz + f0 * (1 + 0.05 * Math.sin(sure * 5)) / oran) % 1;
    const yer = faz * TABLO, j = Math.floor(yer), r = rast();
    b = 0.9 * b + r;
    x[i] = (t[j]! + (t[j + 1]! - t[j]!) * (yer - j)) * acik * duzey + b * gurultu + rast() * 2e-5;
    if (otme) x[i]! += otme.genlik * Math.sin(2 * Math.PI * otme.hz * sure);
    if (s) { alt = (1 - k) * r + k * alt; on = r - alt; tiz = (1 - u) * on + u * tiz; const c = d % 0.51; if (d < 1.7 && c < 0.09) x[i]! += tiz * s * Math.sin(Math.PI * c / 0.09); }
  }
  for (const y of patlama) for (let i = 0; i < oran * 0.06; i++) x[Math.round(y * oran) + i]! += 0.6 * Math.sin(2 * Math.PI * 45 * i / oran) * Math.sin(Math.PI * i / (oran * 0.06));
  return x;
}
export function oda(x: Float32Array, rt: number, oran = 48000, karisim = 0.35): Float32Array {
  const y = new Float32Array(x.length), l = [1427, 1601, 1787, 1973, 2137, 2309, 2503, 2687].map(m => { const n = Math.round(m * oran / 48000); return { z: new Float32Array(n), n, g: 10 ** (-3 * n / oran / rt) }; }), g = [241, 83].map(m => ({ z: new Float32Array(Math.round(m * oran / 48000)) }));
  for (let i = 0; i < x.length; i++) {
    let v = 0;
    for (const c of l) { const e = c.z[i % c.n]!; v += e; c.z[i % c.n] = x[i]! + e * c.g; }
    v /= l.length;
    for (const { z } of g) { const e = z[i % z.length]!, w = v + 0.6 * e; z[i % z.length] = w; v = e - 0.6 * w; }
    y[i] = x[i]! + v * karisim * 4;
  }
  return y;
}
export const kirp = (x: Float32Array, sinir: number): Float32Array => x.map(v => Math.max(-sinir, Math.min(sinir, v)));
