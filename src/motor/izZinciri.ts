import type { Efektler, EfektOlcumu, Zincir, ZincirDugumu } from './efekt.ts';

export type SesOku = (konum: number, kare: number, hedef: Float32Array) => void;

const BLOK = 1024;
const GECIS_SN = 0.02;
const ISINMA_SN = 0.4;

interface Kol { z: Zincir; dugumler: ZincirDugumu[]; okunan: number }

const kopyala = (d: ZincirDugumu[]): ZincirDugumu[] => d.map(x => ({ ...x, ayar: { ...x.ayar } }));

export class IzZinciri {
  private e: Efektler;
  private oran: number;
  private kanal: number;
  private oku: SesOku;
  private okuDenetim: SesOku | null;
  private isinmaKuyrukSn: number;
  private kol: Kol;
  private eski: { kol: Kol; gecen: number } | null = null;
  private istenen: ZincirDugumu[] | null = null;
  private yer = NaN;
  private kalan = 0;
  private g: Float32Array;
  private c: Float32Array;
  private d: Float32Array;

  constructor(e: Efektler, dugumler: ZincirDugumu[], oran: number, kanal: number, oku: SesOku, okuDenetim: SesOku | null = null, isinmaKuyrukSn = 2) {
    this.e = e; this.oran = oran; this.kanal = kanal; this.oku = oku; this.okuDenetim = okuDenetim; this.isinmaKuyrukSn = isinmaKuyrukSn;
    this.g = new Float32Array(BLOK * kanal); this.c = new Float32Array(BLOK * kanal); this.d = new Float32Array(BLOK);
    e.canliDenetle(dugumler);
    this.kol = this.yeniKol(kopyala(dugumler));
  }

  get gecikme(): number { return this.kol.z.gecikme; }
  get kuyruk(): number { return this.kol.z.kuyruk; }
  get isinma(): number { return this.pay(this.kol); }
  get isinacak(): number { return this.kalan; }

  basla(konum: number, enErken = -Infinity): void {
    this.tazele();
    this.yer = konum;
    this.kol.okunan = Math.min(konum, Math.max(enErken, konum - this.isinma));
    this.kalan = konum + this.kol.z.gecikme - this.kol.okunan;
  }
  isit(enCok: number): void {
    for (let n = Math.min(enCok, this.kalan); n > 0;) { const m = Math.min(BLOK, n); this.yurut(this.kol, m); this.kalan -= m; n -= m; }
  }

  olcer(dugum: number): EfektOlcumu | null { return this.kol.z.olcer(dugum); }

  dugumler(yeni: ZincirDugumu[]): void {
    this.e.canliDenetle(yeni);
    const k = this.kol, eski = this.istenen ?? k.dugumler;
    if (eski.length !== yeni.length || eski.some((d, i) => d.kimlik !== yeni[i]!.kimlik)) { this.istenen = kopyala(yeni); return; }
    if (this.istenen) { this.istenen = kopyala(yeni); return; }
    let olur = true;
    yeni.forEach((d, i) => {
      olur = k.z.ayarlaToplu(i, this.e.degerler(d.kimlik, d.ayar)) && olur;
      if (d.karisim !== k.dugumler[i]!.karisim) k.z.karisim(i, d.karisim);
      if (d.etkin !== k.dugumler[i]!.etkin) olur = k.z.etkin(i, d.etkin) && olur;
    });
    if (olur) k.dugumler = kopyala(yeni); else this.istenen = kopyala(yeni);
  }

  uret(konum: number, kare: number, cikis: Float32Array): void {
    if (cikis.length < kare * this.kanal) throw new Error('çıkış dizisi kısa');
    if (konum !== this.yer) this.konumla(konum);
    else {
      if (this.kalan > 0) this.isit(this.kalan);
      if (this.istenen && !this.eski) {
        const kol = this.yeniKol(this.istenen);
        this.eski = { kol: this.kol, gecen: 0 };
        this.kol = kol;
        this.istenen = null;
        this.isitKol(kol, konum);
      }
    }
    const gecis = Math.round(this.oran * GECIS_SN);
    for (let i = 0; i < kare;) {
      const n = Math.min(BLOK, kare - i, this.eski ? gecis - this.eski.gecen : BLOK);
      this.yurut(this.kol, n);
      for (let k = 0; k < this.kanal; k++) cikis.set(this.c.subarray(k * n, (k + 1) * n), k * kare + i);
      if (this.eski) {
        this.yurut(this.eski.kol, n);
        for (let k = 0; k < this.kanal; k++) for (let j = 0; j < n; j++) {
          const w = 0.5 - 0.5 * Math.cos(Math.PI * (this.eski.gecen + j + 0.5) / gecis), y = k * kare + i + j;
          cikis[y] = this.c[k * n + j]! * (1 - w) + cikis[y]! * w;
        }
        this.eski.gecen += n;
        if (this.eski.gecen >= gecis) { this.eski.kol.z.sil(); this.eski = null; }
      }
      i += n;
    }
    this.yer = konum + kare;
  }

  sil(): void { this.eski?.kol.z.sil(); this.eski = null; this.kol.z.sil(); }

  private yeniKol(dugumler: ZincirDugumu[]): Kol { return { z: this.e.zincir(dugumler, this.oran, this.kanal, BLOK), dugumler, okunan: 0 }; }

  private tazele(): void {
    this.eski?.kol.z.sil(); this.eski = null; this.kalan = 0;
    if (this.istenen) { const kol = this.yeniKol(this.istenen); this.kol.z.sil(); this.kol = kol; this.istenen = null; }
    else this.kol.z.sifirla();
  }
  private pay(k: Kol): number { return Math.round(this.oran * ISINMA_SN) + Math.min(k.z.kuyruk, Math.round(this.oran * this.isinmaKuyrukSn)); }
  private konumla(konum: number): void { this.tazele(); this.isitKol(this.kol, konum); }

  private isitKol(k: Kol, konum: number): void {
    k.okunan = Math.max(Math.min(0, konum), konum - this.pay(k));
    for (let kalan = konum + k.z.gecikme - k.okunan; kalan > 0;) { const n = Math.min(BLOK, kalan); this.yurut(k, n); kalan -= n; }
  }

  private yurut(k: Kol, kare: number): void {
    const g = this.g.subarray(0, kare * this.kanal);
    g.fill(0);
    this.oku(k.okunan, kare, g);
    let d: Float32Array | null = null;
    if (this.okuDenetim) { d = this.d.subarray(0, kare); d.fill(0); this.okuDenetim(k.okunan, kare, d); }
    k.z.isle(g, this.c, kare, d);
    k.okunan += kare;
  }
}
