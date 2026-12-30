import type { SesCozumu } from '../ortak/sozlesme.ts';
import type { WavDosya } from '../cekirdek/wavDosya.ts';
import { kaynakAkisi } from './akis.ts';
import { kirpikOzeti, tavanlariBul } from './kirpik.ts';
import { ADIM_SN, patlamaBul, yuzdelik } from './patlama.ts';
import { altKes, Birikim, guctenDb, Suzgec, ustKes } from './suzgec.ts';
import { renkOlc } from './tayf.ts';
import { tiniBul } from './tini.ts';
import { sonumler } from './yanki.ts';
import { YukseklikOlcer } from './yukseklik.ts';

const BOS_DB = -140, PARCA = 65536, PERDE_EN_COK_SN = 600, PERDE_KARE = 1500;
const SESSIZ_EN_AZ_SN = 0.1, SESSIZ_KENAR_SN = 0.01, SESSIZ_EN_COK_SN = 20, SESSIZ_PAY_DB = 4, EN_AZ_FARK_DB = 10;
const RENK_ALT = 15, RENK_UST = 20;

class Zarflar {
  tum: Birikim; alcak: Birikim; orta: Birikim; dar: Birikim; duyulan: Birikim; private s: Suzgec[][]; private y = new Float64Array(PARCA); private t = [0, 1, 2, 3, 4].map(() => new Float64Array(PARCA));
  constructor(oran: number, kanal: number, kare: number) {
    const adim = Math.round(oran * ADIM_SN);
    [this.tum, this.alcak, this.orta, this.dar, this.duyulan] = [0, 0, 0, 0, 0].map(() => new Birikim(adim, kare)) as [Birikim, Birikim, Birikim, Birikim, Birikim];
    this.s = Array.from({ length: kanal }, () => [altKes(80, oran), [...altKes(20, oran), ...ustKes(75, oran)], [...altKes(150, oran), ...ustKes(4000, oran)], [...altKes(500, oran), ...ustKes(4000, oran)], [...altKes(80, oran), ...ustKes(16000, oran)]].map(k => new Suzgec(k)));
  }
  ekle(k: readonly Float32Array[]): void {
    k.forEach((x, c) => [this.tum, this.alcak, this.orta, this.dar, this.duyulan].forEach((b, i) => { this.s[c]![i]!.isle(x, this.y); b.ekle(this.y, x.length, c === k.length - 1, c, this.t[i]!); }));
  }
}
export async function patlamaZarflari(w: WavDosya, iptal: AbortSignal): Promise<{ alcak: Float32Array; orta: Float32Array }> {
  const z = new Zarflar(w.bilgi.oran, w.bilgi.kanal, w.bilgi.kare);
  for await (const k of kaynakAkisi(w, PARCA, iptal)) z.ekle(k);
  return { alcak: z.alcak.bitir(), orta: z.orta.bitir() };
}

class Seyrek {
  readonly oran: number; readonly adim: number; l: Float32Array; n = 0; private s: Suzgec; private y = new Float64Array(PARCA); private sira = 0;
  constructor(oran: number, kare: number) { this.adim = Math.round(oran / 8000); this.oran = oran / this.adim; this.s = new Suzgec([...ustKes(1100, oran, false), ...ustKes(1100, oran, false)]); this.l = new Float32Array(Math.ceil(Math.min(kare / this.adim, this.oran * PERDE_EN_COK_SN))); }
  ekle(x: Float32Array): void {
    if (this.n >= this.l.length) return;
    this.s.isle(x, this.y);
    for (; this.sira < x.length && this.n < this.l.length; this.sira += this.adim) this.l[this.n++] = this.y[this.sira]!;
    this.sira -= x.length;
  }
}
function perde(s: Seyrek, yerler: number[]): { hz: number | null; sesli: number } {
  const y = s.l, l0 = Math.floor(s.oran / 550), l1 = Math.ceil(s.oran / 65), W = Math.round(s.oran * 0.04), F: number[] = [], R = new Float64Array(l1 + 1), atla = Math.max(1, Math.floor(yerler.length / PERDE_KARE));
  let say = 0;
  for (let q = 0; q < yerler.length; q += atla) {
    const c = Math.floor(yerler[q]! / s.adim) - ((W + l1) >> 1);
    if (c < 0 || c + W + l1 >= s.n) continue;
    say++;
    let e0 = 0, em = 0, enIyi = 0;
    for (let i = 0; i < W; i++) { e0 += y[c + i]! ** 2; em += y[c + l0 + i]! ** 2; }
    for (let l = l0; l <= l1; l++) { let t = 0; for (let i = 0; i < W; i++) t += y[c + i]! * y[c + i + l]!; R[l] = t / Math.sqrt(e0 * em + 1e-20); if (R[l]! > enIyi) enIyi = R[l]!; em += y[c + l + W]! ** 2 - y[c + l]! ** 2; }
    if (enIyi <= 0.65) continue;
    let l = l0 + 1;
    while (l < l1 && !(R[l]! >= 0.88 * enIyi && R[l]! >= R[l - 1]! && R[l]! >= R[l + 1]!)) l++;
    if (l < l1) F.push(s.oran / l);
  }
  return { hz: F.length ? yuzdelik(F, 0.5) : null, sesli: say ? F.length / say : 0 };
}

function sessizYerler(e: Float32Array, adim: number, oran: number, taban: number): { bas: number; son: number }[] {
  const db = (i: number): number => { let s = 0, n = 0; for (let j = Math.max(0, i - 1); j <= Math.min(e.length - 1, i + 2); j++) { s += e[j]!; n++; } return guctenDb(s / n); };
  const l: { bas: number; son: number }[] = [], kenar = Math.round(oran * SESSIZ_KENAR_SN), enAz = Math.round(oran * SESSIZ_EN_AZ_SN);
  for (let i = 0, a = -1; i <= e.length; i++) {
    const iyi = i < e.length && guctenDb(e[i]!) > BOS_DB && db(i) <= taban + SESSIZ_PAY_DB;
    if (iyi && a < 0) a = i;
    if (!iyi && a >= 0) { const bas = a * adim + kenar, son = i * adim - kenar; if (son - bas >= enAz) l.push({ bas, son }); a = -1; }
  }
  let kalan = Math.round(oran * SESSIZ_EN_COK_SN);
  return l.sort((a, b) => (b.son - b.bas) - (a.son - a.bas)).filter(x => { if (kalan <= 0) return false; x.son = Math.min(x.son, x.bas + kalan); kalan -= x.son - x.bas; return x.son - x.bas >= enAz; }).sort((a, b) => a.bas - b.bas);
}

export async function yukseklikOlc(w: WavDosya, bas: number, son: number, iptal: AbortSignal): Promise<number | null> {
  const y = new YukseklikOlcer(w.bilgi.oran, w.bilgi.kanal);
  for await (const k of kaynakAkisi(w, PARCA, iptal, Math.max(0, bas), Math.min(w.bilgi.kare, son))) y.ekle(k);
  return y.lufs;
}
export async function cozumle(w: WavDosya, iptal: AbortSignal, ilerle: (oran: number) => void = () => {}): Promise<SesCozumu> {
  const { oran, kanal, kare } = w.bilgi, y = new YukseklikOlcer(oran, kanal), z = new Zarflar(oran, kanal, kare), s = new Seyrek(oran, kare), ust = new Float64Array(kanal), alt = new Float64Array(kanal);
  let n = 0;
  for await (const k of kaynakAkisi(w, PARCA, iptal)) {
    y.ekle(k); z.ekle(k); s.ekle(k[0]!);
    k.forEach((x, c) => { for (const v of x) { if (v > ust[c]!) ust[c] = v; if (-v > alt[c]!) alt[c] = -v; } });
    n += k[0]!.length; ilerle(0.85 * n / kare);
  }
  const kirpik = (await tavanlariBul(w, ust, alt, iptal)).reduce<ReturnType<typeof kirpikOzeti>[]>((l, x) => { const y = kirpikOzeti(x.t, oran), z = l[x.kanal]; l[x.kanal] = z ? { ...z, sayi: z.sayi + y.sayi, enUzun: Math.max(z.enUzun, y.enUzun), asan: z.asan + y.asan } : y; return l; }, []).reduce((a, x) => ({ sayi: Math.max(a.sayi, x.sayi), enUzun: Math.max(a.enUzun, x.enUzun), asan: a.asan + x.asan }), { sayi: 0, enUzun: 0, asan: 0 });
  ilerle(0.93);
  const e = z.tum.bitir(), adim = z.tum.adim, p = patlamaBul(z.alcak.bitir(), z.orta.bitir(), 0), duzeyler = (z: Float32Array): number[] => { const l: number[] = []; for (let i = 0; i + 8 <= z.length; i += 4) { let t = 0; for (let j = i; j < i + 8; j++) t += z[j]!; l.push(guctenDb(t / 8)); } return l; }, L = duzeyler(z.duyulan.bitir()), hepsi = duzeyler(e).filter(v => v > BOS_DB), gurultu = yuzdelik(hepsi, 0.08);
  const g = L.filter(v => v > BOS_DB), taban = yuzdelik(g, 0.08), tepe = yuzdelik(g, 0.95), esik = Math.max(taban + 8, tepe - 25), guclu = Math.max(taban + RENK_ALT, tepe - RENK_UST), ak: number[] = [], soz: number[] = [], sessiz: number[] = [];
  let guc = 0;
  L.forEach((v, i) => { const yer = (i * 4 + 4) * adim; if (v > esik) { ak.push(yer); guc += 10 ** (v / 10); if (v > guclu) soz.push(yer); } else if (v > BOS_DB && v <= taban + 3) sessiz.push(yer); });
  const kon = ak.length ? guctenDb(guc / ak.length) : null, f = perde(s, ak), olculur = kon !== null && kon - taban >= EN_AZ_FARK_DB, renk = await renkOlc(w, ak, soz, sessiz, iptal), tini = await tiniBul(w, e, adim, gurultu, iptal);
  ilerle(1);
  const dar = z.dar.bitir();
  return {
    oran, kanal, kare, lufs: y.lufs, tepeDb: y.tepeDb, gurultuDb: hepsi.length ? gurultu : null, farkDb: kon === null ? null : kon - taban, sessizlikler: olculur ? sessizYerler(e, adim, oran, gurultu) : [],
    konusmaDb: kon, konusmaSn: ak.length * 4 * adim / oran, temelHz: f.hz, sesli: f.sesli, patlama: p.sayi, patlamaDb: p.enYuksekDb, kirpik: kirpik.sayi, kirpikUzun: kirpik.enUzun, kirpikAsan: kirpik.asan, dagilim: y.dagilim,
    tinilar: tini.tinilar, tiniPencere: tini.pencere, tinisizPay: tini.tinisizPay, sonum: sonumler(dar), sonumKisa: sonumler(dar, true), renk: renk.duzey, renkFark: renk.fark, bantHz: renk.bantHz, sTepeDb: renk.sTepeDb, sBaskin: renk.sBaskin,
  };
}
