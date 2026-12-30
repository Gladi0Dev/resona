import type { Kesir, Kimlik, Klip, Proje, SesBelgesi } from '../../ortak/proje.ts';
import { ozgunSes } from '../../cekirdek/islemler.ts';
import { karedenOrnek, kareyeCevir } from '../../cekirdek/zamanKodu.ts';
import { enSeyrek, goster, kis, ornekte, pikselde, type Gorunum } from './gorunum.ts';

export const BOY_EN_AZ = 40, BOY_VARSAYILAN = 96, TUT_BOY = 7;
export const boyEnCok = (pencereBoy: number): number => Math.max(BOY_EN_AZ, Math.floor(pencereBoy / 3));
export const boySinirla = (px: number, pencereBoy: number): number => kis(Math.round(px), BOY_EN_AZ, boyEnCok(pencereBoy));
export function katlar(boy: number): { yakin: number; harita: number; cetvel: number } {
  const ic = boy - TUT_BOY, harita = Math.round(kis(ic * 0.25, 15, 30)), yakin = ic - harita;
  return { yakin, harita, cetvel: yakin >= 44 ? 18 : 0 };
}

export interface Sinir { uzunluk: number; en: number; oran: number; enYakin: number }
export const tumBoy = (s: Pick<Sinir, 'uzunluk' | 'oran'>): number => Math.max(s.uzunluk * 1.1, s.oran * 10);
export function gorunenBoy(uzunluk: number, konum: number, oran: number): number {
  if (konum <= tumBoy({ uzunluk, oran }) * 0.98) return uzunluk;
  return Math.ceil((konum + oran) / (oran * 10)) * oran * 10;
}
export function sinirda(g: Gorunum, s: Sinir): Gorunum {
  const sik = kis(g.sik, s.enYakin, Math.max(s.enYakin, enSeyrek(s.uzunluk, s.en, s.oran)));
  return { sik, bas: kis(g.bas, 0, Math.max(0, tumBoy(s) - s.en * sik)) };
}
export function yakinlas(g: Gorunum, x: number, carpan: number, s: Sinir): Gorunum {
  const { sik } = sinirda({ bas: 0, sik: g.sik / carpan }, s);
  return sinirda({ sik, bas: g.bas + x * (g.sik - sik) }, s);
}
export const hepsi = (s: Sinir): Gorunum => sinirda({ bas: 0, sik: Math.max(s.uzunluk * 1.02, s.oran * 10) / Math.max(1, s.en) }, s);
export const eneCevir = (g: Gorunum, eski: number, yeni: number): Gorunum => ({ bas: g.bas, sik: (g.sik * eski) / Math.max(1, yeni) });

export const TUTAMAK = 14, PENCERE_EN_AZ = 2 * TUTAMAK + 16;
export function pencere(g: Gorunum, s: Sinir, enH: number): { a: number; w: number } {
  const k = enH / tumBoy(s), a = g.bas * k, w = s.en * g.sik * k;
  if (w >= PENCERE_EN_AZ) return { a: kis(a, 0, Math.max(0, enH - w)), w: Math.min(w, enH) };
  return { a: kis(a + w / 2 - PENCERE_EN_AZ / 2, 0, Math.max(0, enH - PENCERE_EN_AZ)), w: Math.min(PENCERE_EN_AZ, enH) };
}
const cekmeden = (w: number): number => (w >= PENCERE_EN_AZ ? w : PENCERE_EN_AZ * (1 + Math.log(Math.max(1e-9, w) / PENCERE_EN_AZ)));
const cekmeye = (v: number): number => (v >= PENCERE_EN_AZ ? v : PENCERE_EN_AZ * Math.exp(v / PENCERE_EN_AZ - 1));
export function uctanCek(g0: Gorunum, uc: 'sol' | 'sag', dx: number, s: Sinir, enH: number): Gorunum {
  const k = enH / tumBoy(s), son = g0.bas + s.en * g0.sik, w = cekmeye(cekmeden(s.en * g0.sik * k) + (uc === 'sag' ? dx : -dx));
  const yer = uc === 'sag' ? tumBoy(s) - g0.bas : son, { sik } = sinirda({ bas: 0, sik: Math.min(w / k, yer) / s.en }, s);
  return sinirda({ sik, bas: uc === 'sag' ? g0.bas : son - s.en * sik }, s);
}
export const pencereKaydir = (g0: Gorunum, dx: number, s: Sinir, enH: number): Gorunum => sinirda({ sik: g0.sik, bas: g0.bas + (dx / enH) * tumBoy(s) }, s);
export const pencereOrtala = (g: Gorunum, x: number, s: Sinir, enH: number): Gorunum => sinirda({ sik: g.sik, bas: (x / enH) * tumBoy(s) - (s.en * g.sik) / 2 }, s);

export function kareHizi(p: Proje): Kesir | null {
  const v = p.videolar.find(q => q.goster);
  return v ? p.medya.find(m => m.id === v.medya)?.video?.hiz ?? p.zamanKodu.hiz : null;
}
export const kareBoyu = (oran: number, hiz: Kesir | null): number => (hiz ? (oran * hiz.payda) / hiz.pay : oran / 100);
export const enYakinSik = (oran: number, hiz: Kesir | null): number => kareBoyu(oran, hiz) / 48;
export const kareAtla = (ornek: number, yon: number, oran: number, hiz: Kesir | null): number =>
  Math.max(0, hiz ? karedenOrnek(Math.max(0, kareyeCevir(ornek, oran, hiz) + yon), oran, hiz) : Math.round(ornek + yon * kareBoyu(oran, null)));
export function secilenYer(g: Gorunum, x: number, s: Sinir, hiz: Kesir | null): number {
  const t = ornekte(g, kis(x, 0, s.en)), w = kareBoyu(s.oran, hiz) / g.sik;
  return hiz && w >= 4 && w <= s.en / 8 ? kareAtla(t, 0, s.oran, hiz) : t;
}

export interface Izleme { izliyor: boolean; akiyordu: boolean; konum: number | null }
export const IZLEME_BASI: Izleme = { izliyor: true, akiyordu: false, konum: null };
export const gorunurMu = (g: Gorunum, konum: number, en: number): boolean => { const x = pikselde(g, konum); return x >= 0 && x <= en; };
export const elleDegisti = (d: Izleme, g: Gorunum, konum: number, en: number): Izleme => ({ ...d, izliyor: gorunurMu(g, konum, en) });
export function izle(d: Izleme, g: Gorunum, konum: number, akiyor: boolean, elde: boolean, s: Sinir): { d: Izleme; g: Gorunum } {
  const gorunur = gorunurMu(g, konum, s.en), basladi = akiyor && !d.akiyordu, durdu = !akiyor && d.akiyordu;
  const izliyor = d.izliyor || basladi || gorunur, oynadi = d.konum !== null && d.konum !== konum;
  if (elde) return { d: { izliyor, akiyordu: akiyor, konum }, g };
  const goz = !gorunur && (akiyor || durdu ? izliyor : oynadi);
  return { d: { izliyor: izliyor || goz, akiyordu: akiyor, konum }, g: goz ? sinirda(goster(g, konum, s.en, akiyor && !basladi), s) : g };
}

export class AkanImlec {
  private son: number | null = null; private ham = 0; private anMs = 0;
  sifirla(): void { this.son = null; }
  adim(ham: number, simdiMs: number, akiyor: boolean, oran: number): number {
    const gecen = Math.max(0, simdiMs - this.anMs), once = this.son, durgun = ham === this.ham;
    this.ham = ham; this.anMs = simdiMs;
    if (!akiyor) { this.son = null; return ham; }
    if (once === null || Math.abs(ham - once) > oran * 0.25 + (gecen * oran) / 1000) return (this.son = ham);
    if (durgun) return once;
    const beklenen = once + (gecen * oran) / 1000;
    return (this.son = Math.max(once, beklenen + (ham - beklenen) * Math.min(1, gecen / 150)));
  }
}

export interface CanliKayit { tepeler: readonly number[]; bas: number | null; adim: number; kesin?: boolean }
const ON_TUTAMAC_SN = 0.5;
export const kayitIlki = (bas: number, k: { bas: number; replik: Kimlik | null }, oran: number): number => Math.max(bas, k.bas - (k.replik === null ? 0 : ON_TUTAMAC_SN * oran));
const OBEK = 64;
export class CanliDalga {
  bas: number | null = null; adim = 1; sayi = 0;
  private kesin = false; private t: readonly number[] = []; private obek: number[] = [];
  guncelle(k: CanliKayit | null): boolean {
    if (!k) { const vardi = this.sayi > 0; if (this.t.length || this.bas !== null) this.unut([]); return vardi; }
    const n = k.tepeler.length >> 1;
    let yeni = false;
    if (k.tepeler !== this.t || n < this.sayi) { yeni = this.sayi > 0; this.unut(k.tepeler); }
    if (k.bas !== null && !this.kesin && (this.bas === null || k.kesin !== false)) { yeni ||= this.bas !== k.bas && n > 0; this.bas = k.bas; this.kesin = k.kesin !== false; }
    if (this.sayi === 0) this.adim = k.adim;
    if (n > this.sayi) {
      this.sayi = n; yeni = true;
      for (let o = this.obek.length >> 1; (o + 1) * OBEK <= n; o++) { const [a, b] = this.tara(o * OBEK, (o + 1) * OBEK); this.obek.push(a, b); }
    }
    return yeni;
  }
  private unut(t: readonly number[]): void { this.t = t; this.obek = []; this.sayi = 0; this.bas = null; this.kesin = false; }
  private tara(a: number, b: number): [number, number] {
    let x = Infinity, y = -Infinity;
    for (let i = a; i < b; i++) { x = Math.min(x, this.t[i * 2]!); y = Math.max(y, this.t[i * 2 + 1]!); }
    return [x, y];
  }
  get son(): number { return (this.bas ?? 0) + this.sayi * this.adim; }
  sutun(t0: number, t1: number): [number, number] | null {
    if (this.bas === null) return null;
    let a = Math.max(0, Math.floor((t0 - this.bas) / this.adim + 1e-6));
    const b = Math.min(this.sayi, Math.max(a + 1, Math.ceil((t1 - this.bas) / this.adim - 1e-6)));
    if (t1 <= this.bas || a >= b) return null;
    let x = Infinity, y = -Infinity;
    const kat = (p: number, q: number): void => { x = Math.min(x, p); y = Math.max(y, q); };
    while (a < b) {
      const o = a / OBEK;
      if (Number.isInteger(o) && a + OBEK <= b) { kat(this.obek[o * 2]!, this.obek[o * 2 + 1]!); a += OBEK; }
      else { const c = Math.min(b, (Math.floor(o) + 1) * OBEK); kat(...this.tara(a, c)); a = c; }
    }
    return [x, y];
  }
}

export function canliSutunlar(c: CanliDalga, g: Gorunum, ilk: number, son: number, ciz: (x: number, enAz: number, enCok: number) => void): void {
  if (c.bas === null || !c.sayi) return;
  for (let i = Math.max(0, Math.floor(Math.max(ilk, pikselde(g, c.bas)))), b = Math.min(son, pikselde(g, c.son)); i < b; i++) { const t = c.sutun(g.bas + i * g.sik, g.bas + (i + 1) * g.sik); if (t) ciz(i, kis(t[0], -1, 1), kis(t[1], -1, 1)); }
}

export interface SeritReplik { id: Kimlik; no: number; giris: number; cikis: number; renk: string | null; yazi: string }
export interface SeritKlip { k: Klip; renk: string; belge: SesBelgesi | null; belgeBoy: number }
export interface SeritDizini { uzunluk: number; replikler: SeritReplik[]; ozgun: SeritKlip[]; kayitlar: SeritKlip[] }
const dizinler = new WeakMap<Proje, SeritDizini>();
export function seritDizini(p: Proje): SeritDizini {
  const var_ = dizinler.get(p);
  if (var_) return var_;
  const kisi = new Map(p.karakterler.map(k => [k.id, k])), iz = new Map(p.izler.map(z => [z.id, z])), belge = new Map(p.belgeler.map(b => [b.id, b]));
  const ozgun = new Set(ozgunSes(p)?.klipler.map(k => k.id));
  const d: SeritDizini = { uzunluk: 0, replikler: [], ozgun: [], kayitlar: [] };
  for (const r of p.replikler) {
    const k = kisi.get(r.karakter), metin = r.metin.replace(/\s+/g, ' ').trim();
    d.uzunluk = Math.max(d.uzunluk, r.cikis);
    d.replikler.push({ id: r.id, no: r.no, giris: r.giris, cikis: r.cikis, renk: k?.renk ?? null, yazi: metin && k?.ad ? `${k.ad}: ${metin}` : metin || k?.ad || '' });
  }
  d.replikler.sort((a, b) => a.giris - b.giris || a.no - b.no);
  for (const k of [...p.klipler].sort((a, b) => a.kat - b.kat || a.bas - b.bas)) {
    const z = iz.get(k.iz), b = k.kaynak.tur === 'belge' ? belge.get(k.kaynak.belge) ?? null : null;
    d.uzunluk = Math.max(d.uzunluk, k.bas + k.uzunluk);
    (z?.rol === 'kilavuz' || ozgun.has(k.id) ? d.ozgun : d.kayitlar).push({ k, renk: k.renk ?? z?.renk ?? '#7F8A8E', belge: b, belgeBoy: (b?.kanallar[0] ?? []).reduce((t, x) => t + x.boy, 0) });
  }
  const v = p.videolar.find(q => q.goster);
  if (v) d.uzunluk = Math.max(d.uzunluk, v.bas + v.uzunluk);
  dizinler.set(p, d);
  return d;
}
export const oradaki = (d: SeritDizini, t: number): SeritReplik | null => d.replikler.findLast(r => t >= r.giris && t < r.cikis) ?? null;
