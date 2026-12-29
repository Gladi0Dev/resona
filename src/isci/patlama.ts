import { guctenDb } from './suzgec.ts';

export const ADIM_SN = 0.005;
const PENCERE = 4, KESIM = 110, SUZGEC_MS = 40, EN_KISIK = -70;

export function yuzdelik(a: ArrayLike<number>, q: number): number {
  if (!a.length) return NaN;
  const s = Float32Array.from(a).sort();
  return s[Math.round(q * (s.length - 1))]!;
}
function yumusat(e: Float32Array): Float32Array {
  const c = new Float32Array(e.length);
  for (let i = 0; i < e.length; i++) { let s = 0, n = 0; for (let j = Math.max(0, i - PENCERE + 1); j <= Math.min(e.length - 1, i + PENCERE); j++) { s += e[j]!; n++; } c[i] = guctenDb(s / n); }
  return c;
}

export interface PatlamaBilgisi { sayi: number; enYuksekDb: number | null; kisma: Float32Array | null }
export function patlamaBul(alcak: Float32Array, orta: Float32Array, enCok: number): PatlamaBilgisi {
  const eb = yumusat(alcak), eo = yumusat(orta), n = eb.length, yok: PatlamaBilgisi = { sayi: 0, enYuksekDb: null, kisma: null };
  if (!n) return yok;
  const ust = yuzdelik(eo, 0.95) - 25;
  let guc = 0, say = 0;
  for (const v of eo) if (v > ust) { guc += 10 ** (v / 10); say++; }
  const kon = guctenDb(guc / Math.max(1, say));
  if (!(kon > EN_KISIK)) return yok;
  const ref = yuzdelik(eb.filter((_, i) => eo[i]! > kon - 25), 0.5), esik = Math.max(ref + 10, kon - 15), k = new Float32Array(n);
  let sayi = 0, acik = false, enYuksek = -Infinity;
  for (let i = 0; i < n; i++) {
    const v = eb[i]! - esik;
    if (v > 0) { k[i] = -Math.min(enCok, v + 6); if (!acik) sayi++; enYuksek = Math.max(enYuksek, eb[i]! - kon); }
    acik = v > 0;
  }
  if (!sayi) return yok;
  for (let i = n - 2; i >= 0; i--) k[i] = Math.min(k[i]!, Math.min(0, k[i + 1]! + enCok / 3));
  for (let i = 1; i < n; i++) k[i] = Math.min(k[i]!, Math.min(0, k[i - 1]! + enCok / 8));
  return { sayi, enYuksekDb: enYuksek, kisma: enCok > 0 ? k : null };
}

export function alcakSuzgec(oran: number): Float64Array {
  const boy = 2 * Math.round(oran * SUZGEC_MS / 2000) + 1, m = (boy - 1) / 2;
  const h = Float64Array.from({ length: boy }, (_, i) => { const t = i - m; return (t ? Math.sin(2 * Math.PI * KESIM * t / oran) / (Math.PI * t) : 2 * KESIM / oran) * (0.42 - 0.5 * Math.cos(2 * Math.PI * i / (boy - 1)) + 0.08 * Math.cos(4 * Math.PI * i / (boy - 1))); });
  const s = h.reduce((a, v) => a + v, 0);
  return h.map(v => v / s);
}
export function kismaDb(k: Float32Array, adim: number, konum: number): number {
  const p = konum / adim - 0.5, a = Math.max(0, Math.min(k.length - 1, Math.floor(p))), b = Math.min(k.length - 1, a + 1), q = Math.max(0, Math.min(1, p - a));
  return k[a]! + (k[b]! - k[a]!) * q;
}
