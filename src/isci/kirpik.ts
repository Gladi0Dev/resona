import type { WavDosya } from '../cekirdek/wavDosya.ts';
import type { Efektler } from '../motor/efekt.ts';
import { iptalBak, kaynakAkisi, type Akis, type Kanallar } from './akis.ts';

export const ONARIM = 'onar';
const EN_AZ = 3, UZUN = 4, PAY = 0.001, GENIS_PAY = 0.002, PARCA = 65536, EN_ALCAK = 0.02, EN_UZUN_SN = 64 / 48000, EN_UZUN_KARE = 128, YAN = 136, TUR = 2, ESZAMAN = 4;
export const enUzunOnarim = (oran: number): number => Math.min(EN_UZUN_KARE, Math.round(EN_UZUN_SN * oran));

export class Tavan {
  readonly yon: number; private e: number; private d: number; private son = NaN; private uzun = 0; private ic = 0; private giris = 0; private toplam = 0; private konum = 0;
  yerler: { duzey: number; bas: number; boy: number; koseli: boolean }[] = [];
  constructor(tepe: number, yon: number) { this.yon = yon; this.e = tepe * 0.985; this.d = tepe * 0.002; }
  ekle(x: Float32Array): void {
    for (let i = 0; i < x.length; i++, this.konum++) {
      const v = x[i]! * this.yon, fark = Math.abs(v - this.son);
      if (this.uzun && v >= this.e && fark < this.d) { this.uzun++; this.ic += fark; this.toplam += v; } else {
        if (this.uzun >= 2) this.yerler.push({ duzey: this.toplam / this.uzun, bas: this.konum - this.uzun, boy: this.uzun, koseli: this.uzun >= EN_AZ && (this.giris + fark) / 2 >= Math.max(1.5 * this.d, 5 * this.ic / (this.uzun - 1)) });
        this.uzun = v >= this.e ? 1 : 0; this.ic = 0; this.giris = fark; this.toplam = v;
      }
      this.son = v;
    }
  }
}
export interface KirpikOzeti { sayi: number; enUzun: number; asan: number; yerler: { bas: number; son: number }[] }
export function kirpikOzeti(t: Tavan, oran: number): KirpikOzeti {
  const l = t.yerler.filter(x => x.koseli).sort((a, b) => a.duzey - b.duzey);
  let bas = 0, enCok = 0, ilk = 0;
  for (let i = 0; i < l.length; i++) {
    while (l[i]!.duzey > l[bas]!.duzey * (1 + 2 * PAY)) bas++;
    if (i - bas + 1 > enCok) { enCok = i - bas + 1; ilk = bas; }
  }
  const enUzun = l.slice(ilk, ilk + enCok).reduce((a, x) => Math.max(a, x.boy), 0);
  if (enCok < EN_AZ || enUzun < UZUN) return { sayi: 0, enUzun: 0, asan: 0, yerler: [] };
  const sinir = enUzunOnarim(oran), alt = l[ilk]!.duzey, ust = l[ilk + enCok - 1]!.duzey, yerler = t.yerler.filter(x => x.duzey >= alt * (1 - GENIS_PAY) && x.duzey <= ust * (1 + GENIS_PAY));
  return { sayi: enCok, enUzun, asan: yerler.filter(x => x.boy > sinir).length, yerler: yerler.map(x => ({ bas: x.bas, son: x.bas + x.boy })) };
}
export async function tavanlariBul(w: WavDosya, ust: Float64Array, alt: Float64Array, iptal: AbortSignal): Promise<{ kanal: number; t: Tavan }[]> {
  const l = Array.from(ust, (t, kanal) => [t, alt[kanal]!].map((x, i) => x >= EN_ALCAK ? { t: new Tavan(x, i ? -1 : 1), kanal } : null)).flat().filter(x => x !== null);
  if (l.length) for await (const k of kaynakAkisi(w, PARCA, iptal)) for (const x of l) x.t.ekle(k[x.kanal]!);
  return l;
}

interface Yama { bas: number; ham: Float32Array; yeni: Float32Array }
export interface KirpikOnarimi { yamalar: Yama[][]; tepe: number }
export async function kirpikOnarimi(e: Efektler, w: WavDosya, enCokDb: number, iptal: AbortSignal, ilerle: (biten: number, toplam: number) => void = () => {}): Promise<KirpikOnarimi> {
  const { oran, kanal, kare } = w.bilgi, ust = new Float64Array(kanal), alt = new Float64Array(kanal), sinir = enUzunOnarim(oran), tavan = 10 ** (enCokDb / 20), s: Yama[][] = Array.from({ length: kanal }, () => []);
  for await (const k of kaynakAkisi(w, PARCA, iptal)) k.forEach((x, c) => { for (const v of x) { if (v > ust[c]!) ust[c] = v; if (-v > alt[c]!) alt[c] = -v; } });
  for (const { kanal: c, t } of await tavanlariBul(w, ust, alt, iptal)) for (const y of kirpikOzeti(t, oran).yerler) if (y.son - y.bas <= sinir && y.bas > 0 && y.son < kare) { const ham = w.kanal(c, y.bas, y.son); s[c]!.push({ bas: y.bas, ham, yeni: ham }); }
  const toplam = s.reduce((n, l) => n + l.length, 0) * TUR;
  let biten = 0;
  for (const [c, l] of s.entries()) {
    l.sort((a, b) => a.bas - b.bas);
    for (let tur = 0; tur < TUR; tur++) {
      const sonuc = l.map(y => y.yeni);
      let sira = 0;
      await Promise.all(Array.from({ length: ESZAMAN }, async () => {
        while (sira < l.length) {
          const no = sira++, y = l[no]!, n = y.ham.length, yan = Math.max(2 * n, 128) + YAN - 128, o = Math.max(0, y.bas - yan), b = Math.min(kare, y.bas + n + yan);
          if (no % 64 === 0) await iptalBak(iptal);
          ilerle(++biten, toplam);
          if (tur && !(no && l[no - 1]!.bas + l[no - 1]!.ham.length > o) && !(no + 1 < l.length && l[no + 1]!.bas < b)) continue;
          const x = w.kanal(c, o, b);
          for (let j = no; j >= 0 && l[j]!.bas + EN_UZUN_KARE > o; j--) yamala(x, o, l[j]!);
          for (let j = no + 1; j < l.length && l[j]!.bas < b; j++) yamala(x, o, l[j]!);
          const z = (await e.parca({ efekt: ONARIM, oran, kanallar: [x], bas: y.bas - o, son: y.bas + n - o }, { iptal })).kanallar[0]!;
          sonuc[no] = y.ham.map((v, i) => { const q = z[y.bas - o + i]!, a = Math.abs(v), g = Math.sign(v); return Number.isFinite(q) ? g * Math.min(a * tavan, Math.max(a, q * g)) : v; });
        }
      }));
      l.forEach((y, i) => { y.yeni = sonuc[i]!; });
    }
  }
  return { yamalar: s, tepe: s.reduce((a, l) => l.reduce((b, y) => y.yeni.reduce((d, v) => Math.max(d, Math.abs(v)), b), a), Math.max(...ust, ...alt)) };
}
function yamala(x: Float32Array, o: number, y: Yama): void { for (let i = Math.max(0, o - y.bas); i < y.yeni.length && y.bas + i - o < x.length; i++) x[y.bas + i - o] = y.yeni[i]!; }
export async function* kirpikYaz(a: Akis, yamalar: readonly Yama[][]): AsyncGenerator<Kanallar> {
  const sira = yamalar.map(() => 0);
  let konum = 0;
  for await (const k of a) {
    const son = konum + k[0]!.length;
    yield k.map((z, c) => {
      const l = yamalar[c]!;
      let x = z;
      while (sira[c]! < l.length && l[sira[c]!]!.bas < son) { const y = l[sira[c]!]!; if (x === z) x = z.slice(); yamala(x, konum, y); if (y.bas + y.yeni.length > son) break; sira[c]!++; }
      return x;
    });
    konum = son;
  }
}
