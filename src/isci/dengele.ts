import type { WavDosya } from '../cekirdek/wavDosya.ts';
import { kaynakAkisi, type Akis, type Kanallar } from './akis.ts';
import { kismaDb, yuzdelik } from './patlama.ts';
import { altKes, Birikim, guctenDb, kAgirlik, Suzgec } from './suzgec.ts';

const ADIM_SN = 0.02, YARI = 10, YUMUSAK_SN = 0.15, PARCA = 65536, ALT_PAY = 12, UST_PAY = 30, ORTA = 0.6, KAPI = 10;
export async function dengeEgrisi(w: WavDosya, oran: number, enCok: number, iptal: AbortSignal): Promise<{ egri: Float32Array; adim: number } | null> {
  const { oran: hz, kanal, kare } = w.bilgi, adim = Math.round(hz * ADIM_SN), z = new Birikim(adim, kare), s = Array.from({ length: kanal }, () => new Suzgec([...altKes(80, hz), ...kAgirlik(hz)])), y = new Float64Array(PARCA), t = new Float64Array(PARCA);
  for await (const k of kaynakAkisi(w, PARCA, iptal)) k.forEach((x, c) => { s[c]!.isle(x, y); z.ekle(y, x.length, c === kanal - 1, c, t); });
  const e = z.bitir(), n = e.length;
  if (!n) return null;
  const d = Float32Array.from(e, guctenDb), m = new Float32Array(n);
  for (let i = 0; i < n; i++) { let q = 0, c = 0; for (let j = Math.max(0, i - YARI); j <= Math.min(n - 1, i + YARI); j++) { q += e[j]!; c++; } m[i] = guctenDb(q / c); }
  const dolu = d.filter(v => v > -140);
  if (!dolu.length) return null;
  const esik = Math.max(yuzdelik(dolu, 0.08) + ALT_PAY, yuzdelik(m, 0.95) - UST_PAY), soz = m.filter((_, i) => d[i]! > esik);
  if (!soz.length) return null;
  const orta = yuzdelik(soz, ORTA), g = new Float32Array(n);
  let son = 0, ilk = -1;
  for (let i = 0; i < n; i++) { if (d[i]! > esik) { son = Math.max(-enCok, Math.min(enCok, (orta - m[i]!) * oran)); if (ilk < 0) { ilk = i; g.fill(son, 0, i); } } g[i] = son; }
  const a = 1 - Math.exp(-ADIM_SN / YUMUSAK_SN);
  let v = g[0]!;
  for (let i = 0; i < n; i++) g[i] = v += a * (g[i]! - v);
  for (let i = n - 1; i >= 0; i--) g[i] = v += a * (g[i]! - v);
  let once = 0, sonra = 0;
  for (let i = 0; i < n; i++) if (m[i]! > orta - KAPI) { once += e[i]!; sonra += e[i]! * 10 ** (g[i]! / 10); }
  const kayma = guctenDb(sonra) - guctenDb(once);
  return { egri: g.map(v => v - kayma), adim };
}
export async function* egriUygula(a: Akis, egri: Float32Array, adim: number): AsyncGenerator<Kanallar> {
  let konum = 0;
  for await (const k of a) {
    const c = k.map(z => new Float32Array(z.length)), n = k[0]!.length;
    for (let i = 0; i < n; i++) { const g = 10 ** (kismaDb(egri, adim, konum + i) / 20); for (let j = 0; j < c.length; j++) c[j]![i] = k[j]![i]! * g; }
    konum += n;
    yield c;
  }
}
