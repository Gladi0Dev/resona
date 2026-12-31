import type { MiksGoruntusu, MiksKlibi } from '../ortak/sozlesme.ts';
import { ornekleyici, type Ornekleyici } from './ornekleyici.ts';

export type KaynakOku = (kaynak: number, bas: number, kare: number) => Float32Array | null;
export type ZincirOku = (iz: number, konum: number, kare: number, sol: Float64Array, sag: Float64Array) => boolean | null;
export type Kisim = 'hepsi' | 'ana' | 'anaDisi';

interface HazirIz { klipler: HazirKlip[]; enSon: Float64Array; tekKanal: boolean }
interface HazirKlip { k: MiksKlibi; kaynak: number; kanal: number; sira: number; oranli: Ornekleyici | null; pay0: number }
interface Hazir { izler: HazirIz[]; soloVar: boolean }

const hazirlar = new WeakMap<MiksGoruntusu, Hazir>();

function hazirla(g: MiksGoruntusu): Hazir {
  const eski = hazirlar.get(g);
  if (eski) return eski;
  const yer = new Map(g.kaynaklar.map((k, i) => [k.id, i] as const));
  const izler: HazirIz[] = g.izler.map(() => ({ klipler: [], enSon: new Float64Array(0), tekKanal: false }));
  g.klipler.forEach((k, sira) => {
    const kaynak = yer.get(k.kaynak), iz = izler[k.iz];
    if (kaynak === undefined || !iz || !(k.uzunluk > 0)) return;
    const s = g.kaynaklar[kaynak]!;
    const oranli = s.oran === g.oran ? null : ornekleyici(s.oran, g.oran);
    const pay0 = oranli ? Math.round(k.kaynakBas * oranli.payda) : Math.round(k.kaynakBas);
    iz.klipler.push({ k, kaynak, kanal: s.kanal, sira, oranli, pay0 });
  });
  for (const iz of izler) {
    iz.klipler.sort((a, b) => a.k.bas - b.k.bas || a.sira - b.sira);
    iz.enSon = new Float64Array(iz.klipler.length);
    iz.tekKanal = iz.klipler.length > 0 && iz.klipler.every(c => c.kanal === 1);
    let son = -Infinity;
    iz.klipler.forEach((h, i) => { son = Math.max(son, h.k.bas + h.k.uzunluk); iz.enSon[i] = son; });
  }
  const h = { izler, soloVar: g.izler.some(i => i.solo) };
  hazirlar.set(g, h);
  return h;
}

function kesisen(iz: HazirIz, bas: number, son: number, hedef: HazirKlip[]): void {
  hedef.length = 0;
  let alt = 0, ust = iz.klipler.length;
  while (alt < ust) { const o = (alt + ust) >> 1; if (iz.klipler[o]!.k.bas < son) alt = o + 1; else ust = o; }
  for (let i = alt - 1; i >= 0 && iz.enSon[i]! > bas; i--) {
    const h = iz.klipler[i]!;
    if (h.k.bas + h.k.uzunluk > bas) hedef.push(h);
  }
}

const duyulur = (g: MiksGoruntusu, h: Hazir, i: number): boolean => { const m = g.izler[i]!; return !m.sustur && (!h.soloVar || m.solo) && m.kazanc !== 0; };

export interface IzBilgisi { tekKanal: boolean; adalar: [bas: number, son: number][]; imza: string }
export function izBilgisi(g: MiksGoruntusu, i: number): IzBilgisi | null {
  const h = hazirla(g), iz = h.izler[i]!;
  if (!iz.klipler.length || !duyulur(g, h, i)) return null;
  const adalar: [number, number][] = [];
  let imza = `${iz.tekKanal ? 1 : g.izler[i]!.mono}`;
  for (const { k, kaynak } of iz.klipler) {
    const s = g.kaynaklar[kaynak]!, son = k.bas + k.uzunluk, a = adalar.at(-1);
    if (a && k.bas <= a[1]) a[1] = Math.max(a[1], son); else adalar.push([k.bas, son]);
    imza += `|${s.yol}|${s.oran}|${s.kanal}|${s.kare}|${k.bas}|${k.uzunluk}|${k.kaynakBas}|${k.kazanc}|${k.girisFade}|${k.cikisFade}|${k.girisCapraz === true}|${k.cikisCapraz === true}|${k.kat}`;
  }
  return { tekKanal: iz.tekKanal, adalar, imza };
}

export function gerekenler(g: MiksGoruntusu, bas: number, son: number, f: (kaynak: number, bas: number, son: number) => void, yalniz = -1): void {
  const h = hazirla(g), liste: HazirKlip[] = [];
  for (const iz of yalniz < 0 ? h.izler : [h.izler[yalniz]!]) {
    kesisen(iz, bas, son, liste);
    for (const c of liste) {
      const a = Math.max(bas, c.k.bas) - c.k.bas, b = Math.min(son, c.k.bas + c.k.uzunluk) - c.k.bas;
      if (!c.oranli) { f(c.kaynak, c.pay0 + a, c.pay0 + b); continue; }
      const o = c.oranli;
      f(c.kaynak, Math.floor((c.pay0 + a * o.pay) / o.payda) - o.yari, Math.floor((c.pay0 + b * o.pay) / o.payda) + o.yari + 1);
    }
  }
}

const YARIM_GUC = Math.SQRT1_2, EN_AZ_YER = 1024;
let topL = new Float64Array(0), topR = new Float64Array(0), izL = new Float64Array(0), izR = new Float64Array(0), kalan = new Float64Array(0);
let gecici = new Float32Array(0);
const etkin: HazirKlip[] = [];

function izHam(iz: HazirIz, konum: number, kare: number, oku: KaynakOku, mono: number): boolean {
  kesisen(iz, konum, konum + kare, etkin);
  if (!etkin.length) return false;
  const binme = etkin.length > 1;
  if (binme) { etkin.sort((a, b) => b.k.kat - a.k.kat || b.sira - a.sira); kalan.fill(1, 0, kare); }
  izL.fill(0, 0, kare); izR.fill(0, 0, kare);
  for (const c of etkin) klipEkle(c, konum, kare, oku, binme, c.kanal === 1 ? mono : 1);
  return true;
}

function yerAc(kare: number): void {
  if (topL.length >= kare) return;
  const n = Math.max(kare, EN_AZ_YER);
  topL = new Float64Array(n); topR = new Float64Array(n); izL = new Float64Array(n); izR = new Float64Array(n); kalan = new Float64Array(n);
}

export function zincirGirisi(g: MiksGoruntusu, i: number, konum: number, kare: number, oku: KaynakOku, hedef: Float32Array, yer: number, boy: number): void {
  yerAc(kare);
  const iz = hazirla(g).izler[i]!;
  if (!izHam(iz, konum, kare, oku, iz.tekKanal ? 1 : g.izler[i]!.mono)) return;
  for (let n = 0; n < kare; n++) hedef[yer + n] = izL[n]!;
  if (hedef.length > boy) for (let n = 0; n < kare; n++) hedef[boy + yer + n] = izR[n]!;
}

function topla(g: MiksGoruntusu, konum: number, kare: number, oku: KaynakOku, olcer: Float32Array | undefined, zincir: ZincirOku | null, sanal: number, kisim: Kisim): void {
  const h = hazirla(g);
  yerAc(kare);
  topL.fill(0, 0, kare); topR.fill(0, 0, kare);
  for (let i = 0; i < h.izler.length; i++) {
    const m = g.izler[i]!;
    if (!duyulur(g, h, i) || (kisim !== 'hepsi' && (m.anaDisi === true) !== (kisim === 'anaDisi'))) continue;
    const iz = h.izler[i]!, sonra = m.zincir.length > 0 && iz.tekKanal, kazanc = m.kazanc * (sonra ? m.mono : 1);
    const islenmis = zincir && m.zincir.length ? zincir(i, sanal, kare, izL, izR) : null;
    if (!(islenmis ?? izHam(iz, konum, kare, oku, sonra ? 1 : m.mono))) continue;
    const sol = kazanc * (m.pan > 0 ? 1 - m.pan : 1), sag = kazanc * (m.pan < 0 ? 1 + m.pan : 1);
    let tepe = 0;
    for (let n = 0; n < kare; n++) {
      const l = izL[n]! * sol, r = izR[n]! * sag;
      topL[n]! += l; topR[n]! += r;
      const a = l < 0 ? -l : l, b = r < 0 ? -r : r;
      if (a > tepe) tepe = a;
      if (b > tepe) tepe = b;
    }
    if (olcer && tepe > olcer[i]!) olcer[i] = tepe;
  }
}

export function anaGirisi(g: MiksGoruntusu, konum: number, kare: number, oku: KaynakOku, olcer: Float32Array | undefined, zincir: ZincirOku | null, sanal: number, kisim: Kisim, sol: Float64Array, sag: Float64Array): void {
  topla(g, konum, kare, oku, olcer, zincir, sanal, kisim);
  for (let n = 0; n < kare; n++) { sol[n] = topL[n]!; sag[n] = topR[n]!; }
}

export function karistir(g: MiksGoruntusu, konum: number, kare: number, oku: KaynakOku, cikis: Float32Array, olcer?: Float32Array, zincir: ZincirOku | null = null, sanal = konum): void {
  const h = hazirla(g);
  topla(g, konum, kare, oku, olcer, zincir, sanal, 'hepsi');
  const ana = g.anaKazanc;
  let tl = 0, tr = 0;
  for (let n = 0; n < kare; n++) {
    const l = Math.fround(topL[n]! * ana), r = Math.fround(topR[n]! * ana);
    cikis[2 * n] = l; cikis[2 * n + 1] = r;
    const a = l < 0 ? -l : l, b = r < 0 ? -r : r;
    if (a > tl) tl = a;
    if (b > tr) tr = b;
  }
  if (olcer) {
    const s = h.izler.length;
    if (tl > olcer[s]!) olcer[s] = tl;
    if (tr > olcer[s + 1]!) olcer[s + 1] = tr;
  }
}

function klipEkle(c: HazirKlip, konum: number, kare: number, oku: KaynakOku, binme: boolean, mono: number): void {
  const k = c.k;
  const bas = Math.max(konum, k.bas), son = Math.min(konum + kare, k.bas + k.uzunluk), n = son - bas;
  if (n <= 0) return;
  const ici = bas - k.bas, yer = bas - konum, kanal = c.kanal;
  let veri: Float32Array | null;
  if (!c.oranli) veri = oku(c.kaynak, c.pay0 + ici, n);
  else {
    const o = c.oranli, p = c.pay0 + ici * o.pay;
    const ilk = Math.floor(p / o.payda), sonK = Math.floor((p + (n - 1) * o.pay) / o.payda);
    const ham = oku(c.kaynak, ilk - o.yari + 1, sonK - ilk + 2 * o.yari);
    if (!ham) veri = null;
    else {
      if (gecici.length < n * kanal) gecici = new Float32Array(n * kanal);
      o.cevir(ham, kanal, p - ilk * o.payda, n, gecici);
      veri = gecici;
    }
  }
  const { girisFade: gf, cikisFade: cf, girisCapraz, cikisCapraz, uzunluk } = k, kazanc = k.kazanc * mono;
  for (let i = 0; i < n; i++) {
    const t = ici + i;
    let f = 1, orter = 1;
    if (t < gf) { f = 0.5 - 0.5 * Math.cos(Math.PI * (t + 0.5) / gf); if (girisCapraz) orter = f; }
    const u = uzunluk - t;
    if (u <= cf) { const e = 0.5 - 0.5 * Math.cos(Math.PI * (u - 0.5) / cf); f *= e; if (cikisCapraz) orter *= e; }
    const y = yer + i;
    let w = f * kazanc;
    if (binme) { w *= kalan[y]!; kalan[y]! *= 1 - orter; }
    if (!veri) continue;
    if (kanal === 1) { const x = veri[i]! * w; izL[y]! += x; izR[y]! += x; }
    else if (kanal === 2) { izL[y]! += veri[2 * i]! * w; izR[y]! += veri[2 * i + 1]! * w; }
    else {
      const q = i * kanal;
      let l = veri[q]!, r = veri[q + 1]!;
      if (kanal === 6 || kanal === 8) {
        const m = veri[q + 2]! * YARIM_GUC;
        l += m + veri[q + 4]! * YARIM_GUC; r += m + veri[q + 5]! * YARIM_GUC;
        if (kanal === 8) { l += veri[q + 6]! * YARIM_GUC; r += veri[q + 7]! * YARIM_GUC; }
      }
      izL[y]! += l * w; izR[y]! += r * w;
    }
  }
}
