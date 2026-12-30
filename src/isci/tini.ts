import type { Tini } from '../ortak/sozlesme.ts';
import type { WavDosya } from '../cekirdek/wavDosya.ts';
import { iptalBak, type Akis, type Kanallar } from './akis.ts';
import { yuzdelik } from './patlama.ts';
import { bantGecir, guctenDb, Suzgec } from './suzgec.ts';
import { GucTayfi } from './tayf.ts';

const EN_COK_PENCERE = 30, ALT_HZ = 40, UST_HZ = 4000, CIKINTI = 10, EN_COK_TINI = 12, KOMSU = 14, YAKIN = 3, SESSIZ_PAY = 6;
export interface TiniOlcumu { tinilar: Tini[]; pencere: number; tinisizPay: number }
export async function tiniBul(w: WavDosya, zarf: Float32Array, adim: number, taban: number, iptal: AbortSignal): Promise<TiniOlcumu> {
  const { oran } = w.bilgi, n = oran >= 80000 ? 32768 : 16384, uz = Math.ceil(n / adim), yerler: number[] = [], sinir = taban + SESSIZ_PAY;
  for (let i = 0; i + uz <= zarf.length;) {
    let bozuk = -1;
    for (let j = i; j + 4 <= i + uz; j += 4) { const d = guctenDb((zarf[j]! + zarf[j + 1]! + zarf[j + 2]! + zarf[j + 3]!) / 4); if (d > sinir || d < -140) bozuk = j; }
    if (bozuk < 0) { yerler.push(i * adim); i += uz >> 1; } else i = bozuk + 4;
  }
  if (!yerler.length) return { tinilar: [], pencere: 0, tinisizPay: 0 };
  const g = new GucTayfi(w, n);
  for (const y of yerler.slice(0, EN_COK_PENCERE)) { await iptalBak(iptal); g.ekle(y); }
  const p = g.toplam.map(v => v / g.sayi), d = g.adimHz, l: Tini[] = [];
  for (let k = Math.ceil(ALT_HZ / d); k < Math.min(n / 2 - KOMSU, UST_HZ / d); k++) {
    if (!(p[k]! > p[k - 1]! && p[k]! >= p[k + 1]!)) continue;
    const yan: number[] = [];
    for (let j = Math.max(1, k - KOMSU); j <= k + KOMSU; j++) if (Math.abs(j - k) > YAKIN) yan.push(p[j]!);
    const cikinti = guctenDb(p[k]!) - guctenDb(yuzdelik(yan, 0.5));
    if (!(cikinti >= CIKINTI)) continue;
    const a = guctenDb(p[k - 1]!), b = guctenDb(p[k]!), c = guctenDb(p[k + 1]!);
    l.push({ hz: (k + 0.5 * (a - c) / (a - 2 * b + c)) * d, cikinti, duzeyDb: guctenDb(p[k - 1]! + p[k]! + p[k + 1]!) });
  }
  l.sort((a, b) => b.duzeyDb - a.duzeyDb);
  const toplam = g.bant(80, 16000), ton = l.reduce((s, t) => { if (t.hz < 80) return s; const k = Math.round(t.hz / d); let q = 0; for (let j = k - YAKIN; j <= k + YAKIN; j++) q += p[j]!; return s + q; }, 0);
  return { tinilar: l.slice(0, EN_COK_TINI), pencere: yerler.length, tinisizPay: guctenDb(Math.max(toplam - ton, toplam * 1e-4)) - guctenDb(toplam) };
}

const GENISLIK = 8, YUMUSAK_SN = 0.02;
export async function* tiniCentik(a: Akis, oran: number, kanal: number, l: readonly Tini[], derinlik: number): AsyncGenerator<Kanallar> {
  const s = l.map(t => ({ taban: 10 ** (-Math.min(derinlik, t.cikinti) / 20), guc: 2 * kanal * 10 ** (t.duzeyDb / 10), orta: 0, k: Array.from({ length: kanal }, () => new Suzgec([bantGecir(t.hz, oran, t.hz / Math.max(GENISLIK, t.hz / 100))])) })), q = 1 - Math.exp(-1 / (oran * YUMUSAK_SN));
  for await (const x of a) {
    const n = x[0]!.length, c = x.map(z => Float64Array.from(z)), b = x.map(() => new Float64Array(n));
    for (const t of s) {
      c.forEach((z, i) => t.k[i]!.isle(z, b[i]!));
      for (let i = 0; i < n; i++) {
        let p = 0;
        for (const z of b) p += z[i]! * z[i]!;
        t.orta += q * (p - t.orta);
        const g = Math.max(t.taban, Math.sqrt(Math.max(0, 1 - t.guc / (t.orta + 1e-30)))) - 1;
        for (let j = 0; j < kanal; j++) c[j]![i] = c[j]![i]! + g * b[j]![i]!;
      }
    }
    yield c.map(z => Float32Array.from(z));
  }
}
